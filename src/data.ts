import roleJson from '../web/data/roles.json'
import gamesJson from '../web/data/games.json'
import catalogue from '../web/data/champions.json'
import audit from '../web/data/audit.json'

export type Team = 0 | 1
export type Duo<T> = [T, T]
export type Role = (typeof ROLES)[number]
export const ROLES = ['top', 'jng', 'mid', 'bot', 'sup'] as const
export const BOTH: Team[] = [0, 1]
export function opposite(side: Team): Team {
  return side === 0 ? 1 : 0
}
export type Champion = {
  id: string
  en: string
  zh: string
  alias: string
  local: string[]
  roles: Role[]
  spring: boolean
}
export type Side = {
  name: string
  won: boolean
  picks: string[]
  bans: string[]
  byRole: string[]
  players: string[]
  gd15: number | null
  dragon: boolean | null
  tower: boolean | null
}
export type Match = {
  id: string
  date: string
  region: string
  split: string
  playoffs: boolean
  patch: string
  n: number
  first: Team
  sides: Duo<Side>
  series: string
}
export const champions = catalogue as Champion[]
export const allIds = champions.map((x) => x.id)
export const byId = Object.fromEntries(champions.map((x) => [x.id, x])) as Record<string, Champion>
export const has = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(byId, id)
export const heroIndex = new Map(allIds.map((id, index) => [id, index]))
const roleWeeks = Object.keys(roleJson).sort()
const datedRoles = new Map<string, Role[][]>()
const weekCache = new Map<string,string>()
export function roleWeek(cutoff?: string) {
 const day=cutoff?.slice(0,10)
 if (!day) return roleWeeks[roleWeeks.length - 1]
 if (weekCache.has(day)) return weekCache.get(day)!
 const monday=[...roleWeeks].reverse().find((v)=>v<=day) || ''
 weekCache.set(day,monday)
 return monday
}
export function rolesAt(id:string, cutoff?:string): Role[] {
 const week=roleWeek(cutoff)
 if(!week) return byId[id].roles
 if (!datedRoles.has(week)){
 const rows=(roleJson as Record<string,string[]>)[week]
 datedRoles.set(week,rows.map((row)=>[...row].map((value)=>ROLES[+value])))
 }
 return datedRoles.get(week)![heroIndex.get(id)!]
}
export const games = gamesJson as unknown as Match[]
export const metadata = audit
export const matches = new Map(games.map((g) => [g.id, g]))
export const series = new Map<string, Match[]>()
export const archives: Record<string, Match[]> = Object.create(null)
export const priors = new Map<string, Set<string>>()
for (const g of games) {
  const group = series.get(g.series) || []
  priors.set(g.id, new Set(group.flatMap((old) => old.sides.flatMap((team) => team.picks))))
  group.push(g)
  series.set(g.series, group)
  for (const side of g.sides) (archives[side.name] ??= []).push(g)
}
export const demoId = 'LOLTMNT02_411078'
export const demo = matches.get(demoId)!
export const names = Object.keys(archives).sort((a, b) => a.localeCompare(b))
export const regions = Object.keys(metadata.regions).sort()
export const historical = (g: Match, team: string) => g.sides.find((x) => x.name === team)!
export const teamNo = (g: Match, team: string): Team => (g.sides[0].name === team ? 0 : 1)
export function initials(name: string) {
  const abbr: Record<string, string> = {
    Cloud9: 'C9',
    FlyQuest: 'FLY',
    'Team Liquid': 'TL',
    'Shopify Rebellion': 'SR',
    Dignitas: 'DIG',
    Sentinels: 'SEN',
    'Karmine Corp': 'KC',
    'Bilibili Gaming': 'BLG',
    'Hanwha Life Esports': 'HLE',
    'G2 Esports': 'G2',
    'Gen.G': 'GEN',
    'Dplus Kia': 'DK',
    'KT Rolster': 'KT',
    'DN SOOPers': 'DNS',
    'Kiwoom DRX': 'DRX',
    'HANJIN BRION': 'BRO',
    'BNK FEARX': 'BFX',
    'Nongshim RedForce': 'NS',
    'Top Esports': 'TES',
    'Invictus Gaming': 'IG',
    'Weibo Gaming': 'WBG',
    'JD Gaming': 'JDG',
    'Oh My God': 'OMG',
    "Anyone's Legend": 'AL',
    'EDward Gaming': 'EDG',
    'LGD Gaming': 'LGD',
    'LNG Esports': 'LNG',
    'ThunderTalk Gaming': 'TT',
    'Ultra Prime': 'UP',
    'Team WE': 'WE',
    'Ninjas in Pyjamas': 'NIP',
    'GAM Esports': 'GAM',
    'CTBC Flying Oyster': 'CFO',
    'DetonatioN FocusMe': 'DFM',
    'Fukuoka SoftBank HAWKS gaming': 'SHG',
    'Team Secret Whales': 'TSW',
    'MVK Esports': 'MVK',
    'Deep Cross Gaming': 'DCG',
    'Ground Zero Gaming': 'GZ',
    'Karmine Corp Blue': 'KCB',
    'Team Heretics': 'TH',
    'Movistar KOI': 'MKOI',
    'Team Vitality': 'VIT',
    Fnatic: 'FNC',
    GiantX: 'GX',
    'Natus Vincere': 'NAVI',
    'RED Canids': 'RED',
    'Keyd Stars': 'VKS',
    'paiN Gaming': 'PNG',
    FURIA: 'FUR',
    Disguised: 'DSG',
    'Fluxo W7M': 'FXW7',
  }
  return Object.hasOwn(abbr, name)
    ? abbr[name]
    : name.includes(' ')
      ? name
          .split(/\s+/)
          .map((w) => w[0])
          .join('')
          .slice(0, 4)
          .toUpperCase()
      : name.slice(0, 4).toUpperCase()
}
export function resolveTeam(text: string) {
  const k = normalize(text)
  const exact = names.find((n) => normalize(n) === k)
  if (exact) return exact
  const alias = names.filter((n) => normalize(initials(n)) === k)
  return alias.length === 1 ? alias[0] : text.trim()
}
export function normalize(s: string) {
  return s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\s\-’.·・'\u0300-\u036f]/g, '')
}
const indexes = new Map(
  champions.map((c) => [
    c.id,
    [c.en, c.zh, c.id, ...c.alias.split(' '), ...c.local].map(normalize).filter(Boolean),
  ]),
)
export function searchRank(id: string, q: string) {
  const key = normalize(q)
  if (!key) return 0
  const words = indexes.get(id)!
  if (words[0] === key || words[1] === key) return 0
  if (words.includes(key)) return 1
  if (words.some((n) => n.startsWith(key))) return 2
  return words.some((n) => n.includes(key)) ? 3 : 9
}
export const searchChamp = (id: string, q: string) => searchRank(id, q) < 9
export const isOldPatch = (patch: string) => +patch > 0 && +patch < 16.13
export const catalogFor = (patch: string) =>
  isOldPatch(patch) ? allIds.filter((x) => byId[x].spring) : allIds
export function beforeSeries(id?: string) {
  const g = id && matches.get(id)
  return g ? matches.get(g.series)?.date : undefined
}
export function evidence(team: string, cutoff?: string) {
  return (archives[team] || []).filter((m) => !cutoff || m.date < cutoff)
}
export const modeLabel = (region: string) => (region === 'WLDs' ? 'Worlds' : region)
