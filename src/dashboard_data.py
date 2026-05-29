FEATURED_WEAPON_NAMES = ("Phantom", "Vandal", "Melee", "Operator")

SOCKET_SKIN = "bcef87d6-209b-46c6-8b19-fbe40bd95abc"
SOCKET_CHROMA = "3ad1b2b2-acdb-4524-852f-954a76ddae0a"


def _payload_data(payload):
    if isinstance(payload, dict):
        return payload.get("data", [])
    return []


def _first_present(*values):
    for value in values:
        if value:
            return value
    return None


def _socket_item_id(item, socket_id):
    return (
        item.get("Sockets", {})
        .get(socket_id, {})
        .get("Item", {})
        .get("ID")
    )


def _weapon_key(display_name):
    return str(display_name).lower().replace(" ", "_")


def _fallback_weapon_asset(weapon):
    display_name = weapon.get("displayName")
    return {
        "weapon": display_name,
        "weaponUuid": weapon.get("uuid"),
        "skinDisplayName": display_name,
        "skinDisplayIcon": weapon.get("displayIcon"),
        "skinUuid": None,
        "chromaUuid": None,
    }


def _skin_asset_for_weapon(loadout, weapon):
    weapon_uuid = str(weapon.get("uuid", "")).lower()
    items = {str(key).lower(): value for key, value in loadout.get("Items", {}).items()}
    loadout_item = items.get(weapon_uuid)
    fallback = _fallback_weapon_asset(weapon)

    if not loadout_item:
        return fallback

    skin_uuid = _socket_item_id(loadout_item, SOCKET_SKIN)
    chroma_uuid = _socket_item_id(loadout_item, SOCKET_CHROMA)
    if not skin_uuid:
        return fallback

    for skin in weapon.get("skins", []):
        if str(skin.get("uuid", "")).lower() != str(skin_uuid).lower():
            continue

        chroma_icon = None
        for chroma in skin.get("chromas", []):
            if str(chroma.get("uuid", "")).lower() == str(chroma_uuid).lower():
                chroma_icon = _first_present(
                    chroma.get("displayIcon"),
                    chroma.get("fullRender"),
                )
                break

        icon = _first_present(
            chroma_icon,
            skin.get("displayIcon"),
            (skin.get("levels") or [{}])[0].get("displayIcon"),
            weapon.get("displayIcon"),
        )

        display_name = skin.get("displayName") or weapon.get("displayName")
        if str(display_name).startswith(("Standard", "Melee")):
            icon = weapon.get("displayIcon") or icon

        return {
            "weapon": weapon.get("displayName"),
            "weaponUuid": weapon.get("uuid"),
            "skinDisplayName": display_name,
            "skinDisplayIcon": icon,
            "skinUuid": skin_uuid,
            "chromaUuid": chroma_uuid,
        }

    return fallback


def build_featured_weapons(loadout, weapons_payload):
    weapons_by_name = {
        str(weapon.get("displayName", "")).lower(): weapon
        for weapon in _payload_data(weapons_payload)
    }
    featured = {}

    for display_name in FEATURED_WEAPON_NAMES:
        weapon = weapons_by_name.get(display_name.lower())
        if not weapon:
            featured[_weapon_key(display_name)] = {
                "weapon": display_name,
                "weaponUuid": None,
                "skinDisplayName": display_name,
                "skinDisplayIcon": None,
                "skinUuid": None,
                "chromaUuid": None,
            }
            continue
        featured[_weapon_key(display_name)] = _skin_asset_for_weapon(loadout or {}, weapon)

    return featured


def _parse_rr(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _result_from_rr(rr):
    if rr is None or rr == 0:
        return "neutral"
    if rr > 0:
        return "win"
    return "loss"


def normalize_recent_matches(matches, limit=5):
    recent = []
    for match in list(matches or [])[:limit]:
        rr = _parse_rr(match.get("RankedRatingEarned"))
        recent.append(
            {
                "matchId": match.get("MatchID"),
                "result": _result_from_rr(rr),
                "rr": rr,
                "afkPenalty": _parse_rr(match.get("AFKPenalty")),
                "startedAt": _first_present(
                    match.get("MatchStartTime"),
                    match.get("GameStartTime"),
                    match.get("MatchStartTimeUTC"),
                ),
            }
        )
    return recent


def _latest_tiers(tiers_payload):
    entries = [entry for entry in _payload_data(tiers_payload) if entry.get("tiers")]
    if not entries:
        return []
    return entries[-1].get("tiers", [])


def build_rank_asset(tier, tiers_payload, rr=None):
    try:
        tier_value = int(tier)
    except (TypeError, ValueError):
        tier_value = 0

    tiers = _latest_tiers(tiers_payload)
    rank = next((entry for entry in tiers if entry.get("tier") == tier_value), None)
    if rank is None:
        rank = next((entry for entry in tiers if entry.get("tier") == 0), {})
        tier_value = rank.get("tier", 0)

    return {
        "tier": tier_value,
        "name": rank.get("tierName", "UNRANKED"),
        "icon": _first_present(rank.get("largeIcon"), rank.get("smallIcon")),
        "smallIcon": rank.get("smallIcon"),
        "color": rank.get("color"),
        "rr": rr,
    }


def build_player_rank_assets(current_rank, previous_rank, tiers_payload, rr=None):
    current_rank = current_rank or {}
    previous_rank = previous_rank or {}
    return {
        "current": build_rank_asset(current_rank.get("rank"), tiers_payload, rr=rr),
        "peak": build_rank_asset(current_rank.get("peakrank"), tiers_payload),
        "previous": build_rank_asset(previous_rank.get("rank"), tiers_payload),
    }


def build_agent_asset(character_id, agents_payload, fallback_name=None):
    character_id = str(character_id or "").lower()
    agent = next(
        (
            entry
            for entry in _payload_data(agents_payload)
            if str(entry.get("uuid", "")).lower() == character_id
        ),
        {},
    )
    return {
        "name": agent.get("displayName") or fallback_name or "Unknown",
        "icon": agent.get("displayIcon"),
        "portrait": _first_present(
            agent.get("fullPortraitV2"),
            agent.get("fullPortrait"),
            agent.get("bustPortrait"),
            agent.get("displayIcon"),
        ),
    }
