/** Where each picture is. Kept apart from the renderer, so the interface can use one without the other. */
const FILES = import.meta.glob<string>([
  '../../design/art/{command,mine,solar,habitat,life,water,refinery,vault,shield,turret_base,scaffold,home,smoke,boom,flame}.webp',
  '../../design/art/{turn-turret,turn-raider,turn-hauler,turn-scout,turn-gunship,pebble-wild,pebble-ally}.webp',
  '../../design/art/{seam,icon}-*.webp', '../../design/art/{kryll,motkaj,brakkat}.webp', '../../design/art/sky-*.jpg',
], { eager: true, query: '?url', import: 'default' });

/** The first bakes were named before the ores were. */
export const ORE_FILE: Readonly<Record<string, string>> = { greyline: 'selenium', ember: 'asteros', verdite: 'crystalite', nightglass: 'quazinc', ice: 'ice' };
export const seamArt = (seam: string): string => `seam-${ORE_FILE[seam] ?? seam}`;

export function urlOf(name: string): string {
  const url = FILES[`../../design/art/${name}.webp`] ?? FILES[`../../design/art/${name}.jpg`];
  if (url === undefined) throw new Error(`No art called ${name}`);
  return url;
}
