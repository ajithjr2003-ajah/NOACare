// India clinical administration records use Indian Standard Time, not host local time.
// Modern clinical timestamps only; no DST in India in this scope.
const OFFSET_MS = 330 * 60 * 1000;
export function indiaCivilDate(now = new Date()) {
 const instant = now instanceof Date ? now.getTime() : typeof now === 'number' ? now : NaN;
 const wall = new Date(instant + OFFSET_MS);
 return Number.isFinite(wall.getTime()) && wall.getUTCFullYear() >= 1970 && wall.getUTCFullYear() <= 9999 ? wall.toISOString().slice(0,10) : null;
}
export function indiaClinicalTimestamp(date, time = '00:00') {
 if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '1970-01-01' || typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)) return null;
 const wall = new Date(`${date}T${time}:00Z`);
 if (!Number.isFinite(wall.getTime()) || wall.toISOString().slice(0,16) !== `${date}T${time}`) return null;
 return new Date(wall.getTime() - OFFSET_MS);
}
