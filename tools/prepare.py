"""Turn two CC BY 4.0 annual tables into validated Fearless replay prefixes.

Source: ChainCC. League of Legends esports match dataset, 2026.
https://chaincc.lol/free/data  •  https://creativecommons.org/licenses/by/4.0/
A missing game invalidates dependent later games. Never fill a gap by inference.
"""

import csv
import gzip
import json
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

from tools.assets import ROOT, SPRING, VERSION, catalogue, fetch

LEAGUES = {"LCS", "LCK", "LEC", "LPL", "CBLOL", "LCP", "FST", "MSI", "WLDs", "EWC", "AC"}
POSITIONS = ("top", "jng", "mid", "bot", "sup")
PLAYED = "LOLTMNT02_411078"
OUTPUT = ROOT / "web" / "data"
DATA_URL = "https://chaincc.lol/data/chaincc-{}-2026.csv.gz"
PREFERRED = {
    "top": "Garen Malphite Nasus Teemo Quinn Tryndamere Yorick Singed Riven Warwick",
    "jng": "Briar MasterYi Amumu Fiddlesticks Rammus Khazix Shaco Nunu Warwick Evelynn",
    "mid": "Anivia AurelionSol Fizz Katarina Malzahar Naafiri Swain Veigar Velkoz Xerath Zed",
    "bot": "KogMaw Twitch Vayne Jhin MissFortune",
    "sup": "Blitzcrank Brand Janna Morgana Sona Soraka Yuumi Zilean Zyra",
}
ALIASES = {
    "Sejuani": "猪妹",
    "Swain": "乌鸦",
    "Trundle": "巨魔",
    "Renata": "烈娜塔",
    "Gnar": "纳尔",
    "Alistar": "牛头 老牛",
    "DrMundo": "蒙多",
    "Graves": "男枪",
    "JarvanIV": "皇子 嘉文",
    "LeeSin": "盲僧 瞎子",
    "MonkeyKing": "猴子 悟空",
    "Lucian": "卢锡安 奥巴马",
    "MissFortune": "女枪",
    "Caitlyn": "女警",
    "TwistedFate": "卡牌",
    "Azir": "沙皇",
    "Orianna": "发条",
    "Ziggs": "炸弹人",
    "Kalista": "滑板鞋",
    "Rumble": "兰博",
    "Nautilus": "泰坦",
    "Ezreal": "EZ",
    "Renekton": "鳄鱼",
    "Kaisa": "卡莎",
    "Sivir": "轮子妈",
    "Aatrox": "剑魔",
    "Gangplank": "船长",
    "Yone": "永恩",
    "Xayah": "霞",
    "Galio": "加里奥",
    "KogMaw": "大嘴",
    "Corki": "飞机",
    "Ashe": "寒冰",
    "Vladimir": "吸血鬼",
    "Viego": "佛耶戈 破败王",
    "Kindred": "千珏",
    "KSante": "奎桑提 黑哥",
    "Shyvana": "龙女",
    "Ornn": "奥恩 羊",
    "Maokai": "大树",
    "Sylas": "塞拉斯",
}


# Curated lookup hints, not official translations. No automatic selection on a hit.
LOOKUP = {
    "Aatrox": "aat aa redtrox 아트",
    "Alistar": "ali cow moo 알리 소",
    "Ambessa": "amb 암베",
    "Anivia": "bird 애니비아",
    "Aphelios": "aph aphel 펠리 아펠",
    "AurelionSol": "asol dragon 솔 아우솔 龙王",
    "Blitzcrank": "blitz bc robot 블츠 机器人",
    "Caitlyn": "cait 케틀",
    "Camille": "cam 青钢影 卡蜜尔",
    "Cassiopeia": "cass cassio snake 카시 蛇女",
    "Chogath": "cho chog 大虫子",
    "Darius": "dari 诺手",
    "DrMundo": "mundo doc dr 문도 祖安狂人",
    "Evelynn": "eve 이블 寡妇",
    "Ezreal": "ez 이즈",
    "Fiddlesticks": "fid fidds fiddle 피들 稻草人",
    "Fiora": "fio 剑姬",
    "Gangplank": "gp 갱플 船长",
    "Gragas": "grag 그라 酒桶",
    "Hecarim": "hec heca 人马",
    "Heimerdinger": "heim donger 大头",
    "JarvanIV": "j4 jiv jarv jarvan4 jvan 皇子 자르반 자4 ジャーヴァン",
    "Kaisa": "kaisa 卡莎",
    "Kassadin": "kass kasa 卡萨丁",
    "Katarina": "kat 카타",
    "Kayn": "凯隐",
    "Khazix": "kha kz 螳螂",
    "Kindred": "kind 킨드",
    "KogMaw": "kog km 大嘴",
    "Leblanc": "lb lebl 勒布朗 妖姬 르블",
    "LeeSin": "lee ls 리신 盲僧",
    "Leona": "leo 日女 女坦 蕾欧娜",
    "Lissandra": "liss lissa 冰女 리산",
    "Malphite": "malph malp 石头人 말파",
    "Malzahar": "malz malza 蚂蚱 말자",
    "Maokai": "mao tree 茂凯 마오",
    "MasterYi": "yi my 마이 剑圣",
    "MissFortune": "mf missfortune 미포 女枪 好運姐",
    "MonkeyKing": "wu monkey wk 悟空 오공",
    "Mordekaiser": "morde mord 铁男 모데",
    "Morgana": "morg 莫甘娜 모르가나",
    "Nasus": "dog susan 狗头",
    "Nautilus": "naut 노틸 泰坦",
    "Nidalee": "nid nida 豹女",
    "Nocturne": "noc noct 梦魇 녹턴",
    "Nunu": "nunu 雪人",
    "Orianna": "ori 오리 发条",
    "Pantheon": "panth 潘森 판테",
    "Pyke": "派克",
    "RekSai": "rek 挖掘机 雷克塞",
    "Renekton": "rene renek 鳄鱼 레넥",
    "Renata": "renata ren 烈娜塔",
    "Rengar": "reng 狮子狗",
    "Ryze": "流浪 光头",
    "Sejuani": "sej seju 세주 猪妹",
    "Seraphine": "sera seraph 歌姬 세라핀",
    "Shyvana": "shyv shyva 龙女",
    "Soraka": "raka 奶妈",
    "TahmKench": "tk tahm kench catfish 탐켄치 탐켄 塔姆",
    "Taliyah": "tali 岩雀 탈리야",
    "Thresh": "thresh 锤石 쓰레쉬",
    "Tristana": "trist tris 小炮 트타",
    "Trundle": "trund troll 巨魔",
    "Tryndamere": "trynd tryn 蛮王",
    "TwistedFate": "tf cards 卡牌 트페 逆命",
    "Akshan": "aksh 阿克尚",
    "Azir": "az birdman 沙皇",
    "Bard": "巴德 바드",
    "Annie": "安妮",
    "Belveth": "bel belv 卑尔维斯",
    "Corki": "cork 飞机",
    "Draven": "drav 德莱文",
    "Graves": "grv graves 男枪",
    "Irelia": "ire irel 刀妹",
    "Jinx": "金克斯 金克丝 징크스",
    "Karthus": "karth 死歌",
    "KSante": "ksante ks 奎桑提",
    "Kalista": "kali kal 滑板鞋",
    "Kennen": "ken 凯南",
    "Lucian": "luc 卢锡安",
    "Neeko": "妮蔻",
    "Nami": "娜美",
    "Quinn": "奎因 奎恩",
    "Rumble": "rum 兰博",
    "Rakan": "rak 洛",
    "Riven": "riv 锐雯 瑞文",
    "Sylas": "syl 塞拉斯",
    "Senna": "赛娜 塞纳",
    "Samira": "sam 莎弥拉 萨米拉",
    "Syndra": "syn 辛德拉 球女",
    "Teemo": "提莫 提百万",
    "Udyr": "ud 乌迪尔",
    "Vayne": "vn vay 薇恩",
    "Viego": "vieg 佛耶戈",
    "Xayah": "xay 霞",
    "Zoe": "佐伊",
    "Yone": "永恩",
    "Yorick": "掘墓",
    "Urgot": "螃蟹",
    "Varus": "维鲁斯 韦鲁斯",
    "Velkoz": "vel vk 大眼",
    "Veigar": "veig 小法",
    "Viktor": "vik 三只手",
    "Vladimir": "vlad 吸血鬼 블라디",
    "Volibear": "voli bear 狗熊 볼베",
    "Warwick": "ww wolf 狼人",
    "XinZhao": "xin xz 赵信 짜오",
    "Yasuo": "yas 风男 亚索",
    "Zac": "扎克",
    "Zilean": "zil 时光",
    "Ziggs": "炸弹人 吉格斯",
    "Zyra": "婕拉",
}
LOCALES = (
    "ko_KR",
    "ja_JP",
    "zh_TW",
    "fr_FR",
    "es_ES",
    "de_DE",
    "pt_BR",
    "vi_VN",
    "ru_RU",
    "tr_TR",
    "th_TH",
)


def previous_players():
    path=fetch("https://chaincc.lol/data/chaincc-players-2025.csv.gz", ROOT/".cache/players-2025.csv.gz", b"\x1f\x8b")
    with gzip.open(path,"rt",encoding="utf-8-sig",newline="") as stream:
        yield from csv.DictReader(stream)


def records(name):
    path = fetch(DATA_URL.format(name), ROOT / ".cache" / f"{name}.csv.gz", b"\x1f\x8b")
    with gzip.open(path, "rt", encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)


def flag(value):
    if value not in {"TRUE", "FALSE"}:
        raise ValueError("missing boolean")
    return value == "TRUE"


def optional_number(value):
    return int(float(value)) if value else None


def parse_game(rows, players, ids):
    if len(rows) != 2 or {r["side"] for r in rows} != {"Red", "Blue"}:
        raise ValueError("unpaired sides")
    blue, red = sorted(rows, key=lambda r: r["side"])
    for key in ("game_id", "league", "split", "date", "patch", "game_number", "playoffs"):
        if blue[key] != red[key]:
            raise ValueError("inconsistent metadata")
    if (
        blue["team_name"] != red["opponent_team_name"]
        or red["team_name"] != blue["opponent_team_name"]
        or blue["team_name"] == red["team_name"]
    ):
        raise ValueError("conflicting teams")
    if flag(blue["first_pick"]) == flag(red["first_pick"]) or flag(blue["result"]) == flag(
        red["result"]
    ):
        raise ValueError("inconsistent first pick or result")
    used, sides = set(), []
    for team in (blue, red):
        roster = players[team["game_id"], team["side"]]
        if len(roster) != 5 or {x["position"] for x in roster} != set(POSITIONS):
            raise ValueError("incomplete roster")
        if any(x["team_name"] != team["team_name"] for x in roster):
            raise ValueError("wrong roster")
        roster = sorted(roster, key=lambda r: POSITIONS.index(r["position"]))
        try:
            picks, bans = ([ids[team[f"{k}{i}"]] for i in range(1, 6)] for k in ("pick", "ban"))
            by_role = [ids[x["champion"]] for x in roster]
        except KeyError as exc:
            raise ValueError("missing champion or ban") from exc
        if set(picks) != set(by_role):
            raise ValueError("player picks disagree")
        used.update(picks + bans)
        sides.append(
            {
                "name": team["team_name"],
                "won": flag(team["result"]),
                "picks": picks,
                "bans": bans,
                "byRole": by_role,
                "players": [x["playername"] for x in roster],
                "gd15": optional_number(team["golddiffat15"]),
                "dragon": flag(team["firstdragon"]) if team["firstdragon"] else None,
                "tower": flag(team["firsttower"]) if team["firsttower"] else None,
            }
        )
    if len(used) != 20:
        raise ValueError("repeated champion")
    return {
        "id": blue["game_id"],
        "date": blue["date"],
        "region": blue["league"],
        "split": blue["split"],
        "playoffs": flag(blue["playoffs"]),
        "patch": blue["patch"],
        "n": int(blue["game_number"]),
        "first": 0 if flag(blue["first_pick"]) else 1,
        "sides": sides,
    }


def validate_prefixes(parsed, reasons):
    valid = []
    groups = {}
    for g in sorted(parsed, key=lambda r: (r["date"], r["id"])):
        teams = tuple(sorted(s["name"] for s in g["sides"]))
        key = (g["region"], g["split"], g["playoffs"], g["patch"], teams)
        if g["n"] == 1:
            groups[key] = []
        group = groups.get(key, [])
        if not 1 <= g["n"] <= 5 or g["n"] != len(group) + 1:
            reasons["missing earlier game"] += 1
            continue
        if group:
            diff = datetime.fromisoformat(g["date"]) - datetime.fromisoformat(group[-1]["date"])
            if not 0 < diff.total_seconds() < 12 * 3600:
                reasons["time discontinuity"] += 1
                continue
            wins = Counter(s["name"] for p in group for s in p["sides"] if s["won"])
            if max(wins.values()) >= 3:
                reasons["series already decided"] += 1
                continue
        locked = {p for prev in group for s in prev["sides"] for p in s["picks"]}
        if any(p in locked for s in g["sides"] for p in s["picks"] + s["bans"]):
            reasons["prior pick reused"] += 1
            continue
        g["series"] = group[0]["id"] if group else g["id"]
        group.append(g)
        valid.append(g)
    return valid


def write(name: str, value, folder: Path = OUTPUT):
    folder.mkdir(exist_ok=True, parents=True)
    (folder / name).write_text(
        json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
    )


def build():
    en, zh, spring = catalogue("en_US"), catalogue("zh_CN"), catalogue("en_US", SPRING)
    ids = {v["name"]: k for k, v in en.items()}
    if set(en) != set(zh) or len(ids) != len(en):
        raise RuntimeError("Champion identifiers are inconsistent")
    teams, players, roles = defaultdict(list), defaultdict(list), defaultdict(Counter)
    reasons = Counter()
    for row in records("teams"):
        if row["league"] in LEAGUES:
            teams[row["game_id"]].append(row)
    for row in records("players"):
        if row["game_id"] in teams:
            players[row["game_id"], row["side"]].append(row)
    # Fallback positions are frozen before any 2026 replay. The app normally
    # uses the time-indexed roles built separately by tools.matchups.
    for row in previous_players():
        if row["champion"] in ids and row["position"] in POSITIONS:
            roles[ids[row["champion"]]][row["position"]] += 1
    games = []
    for rows in teams.values():
        try:
            games.append(parse_game(rows, players, ids))
        except (ValueError, KeyError) as exc:
            reasons[str(exc)] += 1
    games = validate_prefixes(games, reasons)
    meta = {
        "source": "ChainCC",
        "url": "https://chaincc.lol/free/data",
        "year": 2026,
        "latest": games[-1]["date"][:10],
        "catalogue": VERSION,
        "inputGames": len(teams),
        "excluded": reasons,
        "games": len(games),
        "series": len({g["series"] for g in games}),
        "regions": Counter(g["region"] for g in games),
        "c9": sum(any(s["name"] == "Cloud9" for s in g["sides"]) for g in games),
    }
    print(json.dumps(meta, indent=2))
    if len(games) + sum(reasons.values()) != len(teams):
        raise RuntimeError("Unaccounted rows")
    if not any(g["id"] == PLAYED and g["first"] == 1 and g["n"] == 5 for g in games):
        raise RuntimeError("Demo game has changed. Review the upstream files before rebuilding.")
    languages = [catalogue(locale) for locale in LOCALES]
    champions = []
    for key in en:
        counts = roles[key]
        positions = [p for p, count in counts.most_common() if count >= 0.075 * counts.total()]
        for role, extra in PREFERRED.items():
            if key in extra.split() and role not in positions:
                positions.append(role)
        if key=="Locke" and not positions:positions=["mid"]
        if not positions:raise ValueError("Missing role "+key)
        champions.append(
            {
                "id": key,
                "en": en[key]["name"],
                "zh": zh[key]["title"],
                "alias": " ".join([zh[key]["name"], ALIASES.get(key, ""), LOOKUP.get(key, "")]),
                "local": sorted({lang[key]["name"] for lang in languages} - {en[key]["name"]}),
                "roles": positions,
                "spring": key in spring,
            }
        )
    write("champions.json", sorted(champions, key=lambda r: r["en"]))
    write("games.json", games)
    write("audit.json", meta)


if __name__ == "__main__":
    build()
