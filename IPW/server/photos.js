import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {check, loginInfo} from './auth.js';

export const photoTables = ['drivers', 'clients', 'vehicles'];
export const uploadLimit = 7_100_000; // 5 MiB as base64 plus form fields

export async function preparePhoto(value, kind) {
  if (value === undefined || value === null) return value;
  const prefix = typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,/.exec(value);
  check(prefix, 422, 'Выберите фотографию JPEG, PNG или WebP');
  const bytes = Buffer.from(value.slice(prefix[0].length), 'base64');
  check(bytes.length <= 5 * 1024 * 1024, 413, 'Размер фотографии не должен превышать 5 МБ');
  try {
    const source = sharp(bytes, {limitInputPixels: 32_000_000, failOn: 'warning'});
    const info = await source.metadata();
    if (info.format !== prefix[1] || info.pages > 1) throw Error();
    const size = kind === 'vehicles' ? 1000 : 480;
    // Re-encode raster data without EXIF, location or original filenames.
    const picture = await source.rotate().resize(size, size, {fit:'inside', withoutEnlargement:true})
      .webp({quality:82}).toBuffer();
    return picture.toString('base64');
  } catch {
    check(false, 422, 'Не удалось прочитать фото. Нужен статичный JPEG, PNG или WebP до 32 Мп.');
  }
}

// Called inside the same transaction that writes the owner.
export async function attachPhoto(db, kind, row, old, content) {
  if (content === undefined) {
    if (old?.photoId) row.photoId = old.photoId;
    return;
  }
  if (old?.photoId) await db.remove('photos', old.photoId);
  delete row.photoId;
  if (content !== null) {
    row.photoId = randomUUID();
    await db.put('photos', {id:row.photoId, kind, owner:row.id, content});
  }
}

export async function servePhoto(store, user, id, res) {
  const photo = await store.read(async db => {
    const record = await db.get('photos', id);
    check(record, 404, 'Фотография не найдена');
    if (record.kind === 'clients' || record.kind === 'accounts') {
      check(user, 401, 'Требуется вход');
      const allowed = record.kind === 'accounts'
        ? user.id === record.owner
        : user.role === 'admin' || (await db.all('orders')).some(
            o => o.driverId === user.driverId && o.clientId === record.owner);
      check(allowed, 403, 'Недостаточно прав');
    }
    return record;
  });
  res.writeHead(200, {'Content-Type':'image/webp', 'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'});
  res.end(Buffer.from(photo.content, 'base64'));
}

export async function profile(store, user) {
  if (!user) return null;
  const person = user.driverId ? await store.read(db => db.get('drivers', user.driverId)) : user;
  return {...loginInfo(user), name:person.name, role:user.role, driverId:user.driverId ?? null, photoId:person.photoId ?? null};
}

export async function setProfilePhoto(store, user, value) {
  check(value !== undefined, 422, 'Выберите фотографию');
  const table = user.driverId ? 'drivers' : 'accounts';
  const content = await preparePhoto(value, table);
  const updated = await store.write(async db => {
    const row = await db.get(table, user.driverId || user.id);
    await attachPhoto(db, table, row, row, content);
    row.updatedAt = new Date().toISOString();
    await db.put(table, row);
    return row;
  });
  return profile(store, user.driverId ? user : updated);
}
