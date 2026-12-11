# Tactical replay format notes

Reverse-engineered layout of `SavedVersion=32` replay saves, first investigated 2026-11-18 against ACE COMBAT 8 executable build 26002268 (Steam app 2288340) and last updated 2026-12-11. It is not an official format specification. All binary scalars are little-endian.

The pass of 2026-11-27 covered 19 saves of 16 missions (M1–M6, M17 and M22–M30); all of them pass the converter's structural validation. Figures below come from those saves unless a section says otherwise; the [fire record](#fire-record-type-35) figures are from 20 saves checked on 2026-12-11.

**Mission numbers.** M*n* is the game's mission *n*, which is recorded as `MissionID` *n*+1. `MapPath` and the first entry of `StringList` use a third numbering, so always go by `MissionID`.

**Confidence.** *Structural* facts are enforced by the parser. *Correlated* and *inferred* meanings are patterns that fit the saves examined; they are not decoded native definitions.

## What is established

The postmission tactical replay is driven by saved object telemetry. Native debriefing actors consume a replay data manager; icons are meshes and their trail uses `NS_DebriefingRibbon`. It is not a pre-rendered movie or a collection of sprite frames. A web viewer can consume the telemetry without recreating the game engine.

Static native inspection identifies the active object hash-table traversal and selection flags, and asset inspection identifies the debriefing icon and ribbon classes. State meanings and event meanings are correlations, kept separate from structural fields.

## Outer save and compression

The file begins with Unreal `GVAS`. `ac8_replay.py` locates the `ReplayFileHeader` tagged property and parses the property list that follows, rather than hard-coding the variable-sized GVAS preamble. FString uses a signed int32 length including the terminator: a positive count is UTF-8 bytes, a negative count is UTF-16LE code units.

Complete property tags contain an FString name; a recursive type-name tree (FString name, uint32 child count, children); a uint32 payload size; uint8 flags; an optional uint32 array index (flag 1); an optional 16-byte property GUID (flag 2); then the payload. `None` ends a property list. Flag 8 indicates native serialization, flag 16 carries a true Boolean, flag 32 is accepted, and extension flag 4 is unsupported. The parser only implements the property shapes needed here. See the [CUE4Parse property-tag implementation](https://github.com/FabianFG/CUE4Parse/blob/master/CUE4Parse/UE4/Assets/Objects/FPropertyTag.cs) for wider Unreal context.

Outer properties used: `ReplayFileHeader`, `BufferSize`, `BufferFrontSize`, `BufferBackSize`, `bBufferCompressed`, `UncompressedBufferSize`, `Buffer`, `SavedVersion`. `Buffer` is a byte array with a uint32 count before its bytes. Compressed buffers are a **raw LZ4 block**, without an LZ4 frame header. The decoder checks match references, bounds and the exact decoded length.

`ReplayFileHeader` includes `MissionID`, `LevelId`, `MapPath`, `GameDifficulty`, `TotalReplayTime`, `CreationTime`, `PlayerPlaneInfos` and other metadata. The converter exports selected mission metadata only; `--inspect` keeps the parsed header.

## Loadouts

`ReplayFileHeader.PlayerPlaneInfos` has four slots of `PlaneID`, `PlaneSWP1`, `PlaneSWP2`. Slot 0 is the player and slots 1–3 are the starting wingmen; an empty slot has `PlaneID` -1. For a wingman, the two weapon IDs are the preset pair of that aircraft. For the player, they are the special weapons chosen (the second is 0 when there is one).

The decoded buffer's trailing data also names the player's loadout: `ReplayRetryData` → `LiveReplayBeginingStatus` holds `Weapon1` and `Weapon2` as `ELiveWeaponID::WID_<name>`. `add_missiles.py` prefers these names and falls back to its ID table. The same area holds checkpoint statuses (ammunition counts, and AI health and marks) that the converter does not parse.

Weapon IDs are the values of the game's `ELiveWeaponID` enum, read on 2026-12-11 from the executable's reflection table (80 entries; the names are `WID_<name>`):

| Range | IDs |
| --- | --- |
| Player and general weapons | 0 NONE, 1 mg, 2 msl, 3 2aam, 4 4aam, 5 4agm, 6 6aam, 7 6agm, 8 8aam, 9 8agm, 10 eml, 11 gpb, 12 grkt, 13 hcaa, 14 hpaa, 15 hvaa, 16 laam, 17 lacm, 18 lagm, 19 lasm, 20 mgp, 21 qaam, 22 rkt, 23 saam, 24 sasm, 25 plsl, 26 sffs, 27 sod, 28 tls, 29 uav, 30 ugb, 31 xsdb, 32 faeb, 33 mpbm, 34 esm, 35 pgun, 36 msl2a, 37 msl2c, 38 msl2b, 39 msl2d, 40 ecm, 41 iews, 42 admm, 43 ugbl, 44 emlt, 45 emlb |
| Sub-weapons and equipment | 100 tgtp, 101 uav_plsl, 102 uav_gun, 103 uav_tls, 104 sod_child, 105 sffs_child, 106 droptank |
| AI weapons | 150 AI_gun, 151 AI_gun_emitter, 152 AI_aagun, 153 AI_aam, 154 AI_longrange_aam, 155 AI_artillery, 156 AI_bomb, 157 AI_ciws, 158 AI_laser_interceptor, 159 AI_rktl, 160 AI_sam, 161 AI_vls, 162 AI_aias_aam, 163 AI_aias_lcn, 164 AI_aias_plc, 165 AI_aias_htb, 166 AI_eml, 167 AI_eml_stonehenge, 168 AI_lpg, 169 AI_mop, 170 AI_rbr, 171 AI_utl, 172 AI_ssm, 173 AI_esm, 174 AI_flakgun, 175 AI_ecm, 176 AI_iews |

The save uses these numbers in the header loadout slots. The [fire record](#fire-record-type-35) does not carry one: it names the weapon blueprint class, and no table linking class to ID has been recovered. The converter matches on the class name.

**Weapon characteristics** (speed, range, damage, blast radius, homing) have not been examined. The game's asset list holds tables that by their names would carry them, none extracted: `Datatables/Information/DT_LiveWeapon`, `Datatables/Player/DT_WeaponSettings`, `Datatables/AI/NPC/Weapon/DT_NPC_Weapon`, `Datatables/Information/DT_CategoryDamageRateForPlayerDataTable` (and `ForNPC`), and the blueprints under `Blueprints/Weapons/`.

| Plane ID | Aircraft | Plane ID | Aircraft |
| --- | --- | --- | --- |
| 7010 | F/A-18C | 19010 | EA-36 |
| 9010 | probably Su-34 | 25010 | F-15E |
| 13010 | A-6E | 27010 | MiG-21bis |
| 14010 | Rafale M | 29010 | MiG-31B |
| 18010 | FA-36 | 38010 | ADFX-02 |

Plane names are identifications from known loadouts, not strings read from the header. A wingman who joins part-way through a mission has no header slot. In M28 the late wingman Little Bee spawns with a group of Rafale M units, and `add_missiles.py` takes the aircraft from that group.

## Decoded buffer and virtual addresses

Decoded bytes hold a front record region, a compacted back record region, and a trailing tagged `LiveReplaySystemSaveGame` section. The trailing section includes `StringList` and `NamedHashToIDMap`.

At byte zero the 16-byte buffer header contains four uint32 values:

| Offset | Meaning |
| --- | --- |
| 0 | Front end, matching `BufferFrontSize` |
| 4 | Virtual start address of the back region |
| 8 | Root record virtual address |
| 12 | Unresolved allocator or tail value |

Native allocation uses a 96 MiB address space. A record pointer is a virtual address, not necessarily a compact file offset. Front addresses map directly; back addresses map to `BufferFrontSize + pointer - virtualBackStart`. `-1` is the linked-list sentinel. The converter indexes both regions and rejects pointers that do not land on a record boundary.

Every record begins:

| Offset | Type | Meaning |
| --- | --- | --- |
| 0 | uint16 | Record size in 8-byte units |
| 2 | uint8 | Payload offset in 4-byte units |
| 3 | uint8 | Record type |

Timestamped track records also have an int32 next pointer at +4, an int32 previous pointer at +8 and float32 seconds at +12. Many event records have an int32 object ID at +16. Always use each record's own payload offset: bytes between the fixed fields and the payload can be alignment padding with leftover values.

## Active object table: critical pitfall

The root record is type 2. Its payload contains 2048 signed int32 hash-bucket pointers (8192 bytes). Walk each bucket's chain of type 3 objects using +4 as the next pointer. **Do not scan all type 3 records and assume they are active.** The compacted back region can keep stale object headers from an earlier recording. Native enumeration follows the root table, and so does the converter. Root +4 is not a reliable count of active objects.

Each active type 3 object occupies 80 bytes:

| Offset | Type | Meaning |
| --- | --- | --- |
| 4 | int32 | Next object in the hash bucket |
| 8 | int32 | Unresolved |
| 12 | int32 | Object ID |
| 16 | int32[8] | Channel heads; -1 means absent |
| 48 | uint16 | Index into `StringList` of the recorded display label; 65535 means none |
| 50 | uint16 | Flags: debriefing selection tests `flags & 0x21`, the player tests `flags & 4`, projectiles have `flags == 2` |
| 52 | uint8 | Icon type enum |
| 53 | uint8 | Category code; 24 is special-cased as wingman in native code |
| 54 | uint8[2] | Unresolved codes |
| 56 | float64[3] | Icon offset, in native **centimeters** |

The category code is **not** proven to be the exported `ELiveGameObjectUniqueType` enum, so do not map it through that enum. `enums.json` holds the recovered icon enum and subtype enum. Observed codes include Air=1, Naval=3, Ground=5, LandBattleShip=11, Drone1=18 and Drone2=19.

Most active objects are not debriefing units. In M28, 883 of 17,978 are; 17,073 are projectiles.

## Object channels

| Channel | Record types | Payload |
| --- | --- | --- |
| 0 | 232–233 | int32 parent ID, uint16 socket string index, uint16 unresolved |
| 1 | 234–237 | Three float64 translation components |
| 2 | 238–241 | Four float32 quaternion components x, y, z, w |
| 3 | 242–245 | Three float64 auxiliary (relative) translation components |
| 4 | 246–249 | Four float32 auxiliary (relative) quaternion components |
| 5 | 250–251 | Complex player flight state; not interpreted or exported |
| 6 | 252 | One uint32, on guided projectiles; see [Projectile channel 6](#projectile-channel-6) |
| 7 | 252–253 | uint32 state mask at the payload start; remaining bytes unresolved |

Translation is in Unreal centimeters; the JSON converts track positions and event locations to meters. Raw Unreal X and Y are horizontal and Z is up. No latitude and longitude, north direction or geographic origin has been recovered. The converter does not compose parent or socket transforms (the viewer does, for components), and it keeps parent and auxiliary tracks for that purpose. Treating every track as an independent world-space marker misplaces attached objects.

Sampling rates differ between objects: about 5 positions per second for the player, fewer for other aircraft. Timestamps are float32 seconds and may repeat at checkpoints or phase transitions. At equal timestamps the reference sampler keeps the last linked record. Record types 234, 238, 242 and 246 are treated as interpolation-eligible; the other variants are conservatively exported as discontinuities. The exact variant meanings and native interpolation are unresolved.

## Event record types

| Type | Attached to | Observed meaning | Confidence |
| --- | --- | --- | --- |
| 24 | unit | float32 resembling health, written when a unit takes damage | correlated |
| 25 | unit | accompanies destruction | correlated |
| 28 | unit | damage-like values | unresolved |
| 29 | unit | three float64 location near a destruction | correlated |
| 35 | (names a projectile) | [fire record](#fire-record-type-35): weapon, shooter, target, projectile | correlated |
| 36 | (flares) | names a flare blueprint | unresolved |
| 37 | projectile | 4 bytes at spawn, often 0.0 or a time a few seconds before launch | unresolved |
| 38 | projectile | [hit record](#hit-record-type-38): time, position, surface normal, what was hit | correlated |
| 39 | projectile | 4 bytes | unresolved |
| 68 | player | [trigger press and release](#player-trigger-type-68) | correlated |
| 69, 71 | player | [weapon selection](#player-weapon-selection-types-71-and-69) | correlated |
| 120 | two child units | 32 bytes, 20–30 per second | unresolved |
| 149 | player | flight-control stream (axes 25–31); no trigger channel | correlated |

The converter copies the raw payload hex of event records below type 232 that belong to exported units into `rawUnitEvents`, excluding types 2–5 and the high-volume type 149. Records attached to projectiles (including type 38) are therefore **not** in the JSON. Not every byte or channel is exported, so the original save remains the source of truth.

## State and destruction

The exported state is always a raw uint32 mask. Observed correlations:

| Bit | Value | Interpretation |
| --- | --- | --- |
| 0 | 1 | Existence; a falling edge correlates with removal |
| 1 | 2 | Alive; a falling edge correlates with destruction |
| 2 | 4 | Target designation |
| 3 | 8 | Unresolved; part of common masks, and toggles on the escort UAVs of M26 and M29 |
| 4 | 16 | Unidentified (see below) |
| 6 | 64 | Enemy affiliation |
| 7 | 128 | Allied affiliation |

Other bits are unresolved. These are observations, not a native enum, and the viewer's colors rely on them as an approximation.

Bit 4 has been seen in mask 91 (bits 0, 1, 3, 4 and 6). In M28, F-4E units carry it at about 134 s, four F-15C units spawn with it at 264 s and turn allied (mask 139) at 324 s, and a group of allied Rafale M units with Little Bee spawns with it at 1051.5 s and turns allied at about 1094 s. Bit 6 is also set in that mask, so it must not be read as "enemy" while bit 4 is set. The viewer shows these units as unidentified (yellow).

Across four early sample exports, all 119 falling alive-bit events matched a type 25 record and a nearby type 29 location. Exported destruction events are marked `confidence: correlated`, and location matching uses a 0.25-second window. No record found so far names an attacker or a weapon for a destruction; the [fire record](#fire-record-type-35) names them for a shot, not for a kill.

## Names and strings

- `StringList` is a mixed pool of recorded strings, not only display labels: level and cinematic paths, weapon blueprints, actor names (`WingmanObj_00_Coster_0`, `WingmanUnit_00_Kate_0`, `AObj01_Air_0_av8b_1`, `EObj01_W1_Bomber_6_tu95_0`), voice and event IDs (`Wingman_Coster_Hit_Enemy`, `LIVE_Harrier_A`) and faction or squad tags (`Ally_Brand`, `Ally_Shark`). Display labels (TU-95, Noise, TASHA, LITTLE BEE, SHADOW 22/ARES) are plain English literals in this pool, not localization keys.
- An object's label is the string at the index in its header. M28 examples: 36 TU-95, 37 MIG-29A, 38 MIRAGE 2000-5, 39 Noise, 40 TASHA, 238 TU-160, 468 B-1, 573 LITTLE BEE. Labels are recorded strings, not proof of a particular 3D mesh, and do not establish radar lock.
- `NamedHashToIDMap` maps a uint32 name hash to an object ID. Its values are distinct, and every debriefing unit in all 19 saves (4,325 of 4,325) appears among them. Many values have no active object record. The hash function is not identified: CRC32, FNV, Unreal `StrCrc32`, `Strihash` and `MemCrc32`, and an attempted CityHash32, did not match any `StringList` entry. [Hit records](#hit-record-type-38) now pair many actor names with unit IDs, which gives known pairs to test further hash candidates against.
- Harrier voice names (`LIVE_Harrier_A`, `E`, `I`) line up with Jackpot 1, 5 and 9. This is circumstantial until the hash is identified.

## Projectiles

Objects with `flags == 2`, no label and no state channel are projectiles. A projectile's first sample is within a few meters of its shooter at launch. Projectile objects can linger at the impact point for several seconds, so a projectile being present is not proof that it is still flying; the converters cut each track at the first stationary segment.

- **Guided and unguided.** Missiles and bombs have channel 6; gun rounds and the Moon 11 railgun slugs do not. This separates guided from unguided projectiles and nothing finer.
- **Weapon and shooter.** Projectile object headers are identical; the [fire record](#fire-record-type-35) names each one's weapon and shooter. For a projectile without a record, the converters fall back to the old inference: the shooter is the nearest unit to the first sample (within 60 m), and acceleration means a missile, a constant speed a gun round.
- **The player's standard gun rounds are not recorded.** The large numbers of player projectiles in the M4 and M5 saves (MiG-21bis) are rounds of the MGP special weapon, which an earlier version of these notes took for the standard gun.

### Projectile channel 6

Channel 6 holds records of type 252, 24 bytes each: header, next (+4), previous (+8), float32 time (+12) and one uint32 at +16 (+20 is 0 in the M28 and M29 probe). The uint32 reads as a kind (low byte: 0, 1 or 2), a category (second byte) and a 16-bit value. It is **not** a shooter, victim or weapon ID as far as the tests below show:

- **Kind 2** (the first record on most missiles) has the same category and value for every shooter in a mission, whatever the weapon: M28 `(2, 33)`, M26 `(2, 39)`, M29 `(2, 144)`, M30 `(2, 135)`.
- **Kind 1** repeats about 20 s apart, and the last record can come 20 s after the first, the missile lifetime. It is not a victim ID or type: M30 has 27 distinct values over 97 kills, M28 153 over 307, M26 38 over 78, and one value maps to several victim labels.
- **Kind 0** is almost unique per victim (M30 64 distinct values for 64 victims); possibly an instance hash, not decoded.
- **Chains** in M28: (2, 1, 1) occurs on 784 projectiles, 4 of them attributed to a kill; (0, 1, 1) on 266, 223 attributed; (1, 1) on 840, 75 attributed. A first record of kind 0 therefore tends to mark a missile that hit a tracked vehicle, possibly guidance or lock state.
- Comparisons against `NamedHashToIDMap` keys and object header +8 found no matches.

## Fire record (type 35)

A type 35 record is written for each shot and names the weapon and who fired it. `Replay.shots()` reads it, and `attribute_kills.py` and `add_missiles.py` use it. It was not decoded before 2026-12-11, so replays converted earlier carry only inferred shooters and weapons.

### Layout

| Offset | Type | Meaning |
| --- | --- | --- |
| 12 | float32 | Time in seconds |
| 16 | int32 | -1: the record is not linked to an object this way |
| P + 0 | float64[3] | Launch position, centimeters |
| P + 24 | float64[3] | Apparently the launch rotation |
| P + 48 | 16 bytes | Unresolved |
| P + 64 | int32 | Target object ID; -1 if none |
| P + 68 | int32 | Shooter object ID |
| P + 72 | int32 | Projectile object ID |
| P + 76 | uint16 | `StringList` index of the weapon blueprint path, such as `/Game/Blueprints/Weapons/MSL/Player/Hpaa/BP_plwp_hpaa_r0` |
| P + 78 | uint16 | `StringList` index of its class, such as `BP_plwp_hpaa_r0_C` |

P is the record's payload offset (24 or 32; records are 112 or 120 bytes).

### Evidence

75,206 records in 20 distinct saves.

- **Every flying projectile has one.** All 70,251 projectile objects that move more than 10 m are named by exactly one record. Projectile objects without a record do not move.
- **Shooter.** The ID is always an active object. The launch position is typically within 15 m of it. About 4% of shots start more than 100 m from it, mostly naval guns, vertical launchers, railguns and submunitions, whose shooter is whoever fired the parent weapon.
- **Weapon.** The player's special weapon classes agree with the loadout in every save where one was fired.
- **Target.** Among 448 aircraft destructions credited to a projectile that passed within 20 m, the target ID was the victim in 426.
- **Shots without a projectile object** also have records: anti-aircraft guns, lasers, barrier pulses, ESM and blast areas.

### Weapon classes

The class gives the weapon family. `plwp_` classes are the player's own weapons; wingmen and other units use `wp_` ones. Suffixes such as `_a0`, `_r0` and `_f0` are variants whose meaning is not established. The standard player gun has no class in any save, and its rounds are not recorded. MGP pod rounds are (`BP_plwp_mgp_r0_C`). `attribute_kills.py` holds the mapping from class to name and to kind (`missile`, `gun`, `bomb`).

Type 36 records name flare blueprints in a similar way. They are not decoded further.

## Hit record (type 38)

A type 38 record marks where and when a projectile struck something or detonated. `attribute_kills.py` uses its time and projectile ID for [kill credit](#kill-attribution-inferred).

### Layout

| Offset | Type | Meaning |
| --- | --- | --- |
| 12 | float32 | Time in seconds |
| 16 | int32 | Projectile object ID |
| P + 0 | float64[3] | Position, centimeters |
| P + 24 | float64[3] | Unit vector, apparently the surface normal; all zero for some unnamed records |
| P + 48 | uint16 | `StringList` index of the level that owns what was hit; 65535 if none |
| P + 50 | uint16 | `StringList` index of the actor or component hit; 65535 if none |
| P + 52 | uint32 | Surface code in the low byte; bit 8 (256) marks a named unit or object |

P is the record's payload offset. Records are 80 or 88 bytes with the same 56-byte payload: P is 24 or 32 so that the payload starts on a 16-byte boundary (true of all records).

### Evidence

8,229 records in 19 saves. The two M1 recordings played with guns only have none.

- **Belongs to a projectile.** 8,227 name an active projectile object, 8,186 of them guided (with channel 6). One projectile has two records.
- **Time.** 8,150 fall within 0.1 s of the end of the projectile's flight, typically 0.017 s (about one frame) after its last moving sample.
- **Position.** Compared with the projectile's last position extrapolated to the record time, the median difference is 3.6 m, 90% are within 10 m and 99% within 19 m.
- **Normal.** All 1,481 hits in sea levels have the vector (0, 0, 1) and surface code 9. Terrain hits use codes 5, 9 and 11, mostly with upward vectors. The vector usually opposes the direction of flight.

### What was hit

| Kind | Records | With a type 24 damage record within 1 ms |
| --- | --- | --- |
| Named unit or object (bit 8 set) | 2,792 | 2,073 |
| Other named: scenery, terrain, sea (bit 8 clear) | 5,212 | 482 (probably splash damage) |
| Unnamed, code 100 | 125 | 123 |
| Unnamed, code 102 | 97 | 1 |
| Other unnamed | 3 | 1 |

For the named-unit hits, the same damage test shifted by 0.37 s matched none.

- **Names identify units.** Taking hits that damaged exactly one unit, 432 level-and-actor names occur at least twice; 422 of them always damaged the same unit (1,040 of 1,057 hits). Aircraft type codes inside the names (`f04e`, `tu95`, `ms29a`, `f22a`) agree with the damaged unit's recorded label. The exceptions are mostly generic names (`Actor_64`, `Obj_Deck3`, hangar map objects) shared by several units, so a name is not guaranteed unique.
- **No unit ID.** The record carries strings, not an object ID. Linking a name to a unit currently needs the damage record at the same instant. In 443 of the named-unit hits that did damage, two or more units were damaged at once.
- **Named hits without damage** (719): 457 carry a name that no single-unit damage links to a unit, 142 name a unit already destroyed and 120 a unit still alive.
- **Code 100** (zero vector) looks like a proximity detonation: the damaged units are fighters and drones, a median 31 m from the recorded point.
- **Code 102** (vector straight up) looks like a detonation that damaged nothing, such as an interception; see [escort UAVs](#escort-uavs-moon-11-inconclusive).

### Coverage

A missing record does not mean much on its own. Many guided projectiles that miss and time out have none.

| Guided projectiles by inferred shooter (counted before the fire record was decoded) | Hit a named unit | Hit scenery | Unnamed | No record |
| --- | --- | --- | --- | --- |
| Player | 872 | 249 | 44 | 372 |
| Wingmen | 348 | 547 | 148 | 745 |
| Others or unknown | 1,572 | 4,387 | 18 | 1,509 |

Unguided projectiles almost never have one (41 records).

Share of destructions with a hit record naming that unit within 0.05 s, using the name links above:

| Victim | Destructions | With such a record |
| --- | --- | --- |
| Aircraft | 995 | 497 (50%) |
| Ships, ground units and buildings | 1,302 | 353 (27%) |
| Components and other objects | 666 | 22 (3%) |

The component figure is probably low partly because the name links only use hits that damaged a single unit.

### Compared with the viewer's attribution

These figures predate the use of the fire record. For the 872 destructions with such a record, the [attribution](#kill-attribution-inferred) of 2026-11-27 chose the same projectile 761 times and another projectile from the same inferred shooter 59 times. It credited nobody 33 times, a player gun kill without a projectile 3 times, and a different or unknown shooter 16 times.

Separately, 82 destructions are credited to a projectile whose own hit record shows it striking a different unit at another time. The hit record names no shooter; the fire record of the same projectile does. A hit at the moment of death is also not proof that it dealt the decisive damage.

## Kill attribution (inferred)

`attribute_kills.py` stores `events[].attacker`. No kill credit is recorded. A projectile's shooter and weapon are recorded (`shooterSource: "recorded"`); which projectile destroyed a unit is decided in two steps.

1. **Hit record** (`recorded-hit`). A [type 38](#hit-record-type-38) record within 0.1 s before (0.05 s after) the destruction whose time matches a damage record (type 24) of the victim within 2 ms. With several, the nearest to the destruction, then one whose recorded target is the victim. Over 20 saves this explains 1,829 of 2,255 credits. It shows that the projectile did damage as the unit died, not that the game credited it.
2. **Geometry**, for the rest, as below.

Rules by weapon type were tested against the hit records and not adopted. Over 1,554 destructions with a matching named hit, geometry alone chose the same shooter in 90.3%; penalising air-to-air weapons on surface targets and the reverse gave 90.0%, requiring a close miss from guns 90.5%, and preferring the recorded target 90.2%.

- The credited projectile is the one whose flight ends at the destruction, within 200 m of the victim. Flights ending within 1 s of it are preferred, closest first. The victim's own shots are left out.
- Confidence is `inferred-high` for a miss under 50 m, or under 100 m when the flight ends within 0.5 s of the destruction; otherwise `inferred-low`. It rates the match of projectile to destruction, not the shooter.
- A flight that ended more than 2 s before the destruction is not considered, so a delayed death goes uncredited or to another projectile. One M26 cruiser was hit at 81.6 s (health 131 to 127) and destroyed 6.3 s later.
- A weak match soon after, and near, another kill is relabelled `inferred-collateral` and credited to that kill's shooter.
- A projectile is not proof of a hit: gun rounds do not home or explode near a target, and overlapping missiles, friendly fire, wreckage and collisions can all be misattributed.
- Without a fire record, the shooter must be within 60 m of the projectile's first sample, and a lone slow gun round with no burst around it is not counted as evidence.
- **Player gun kills** (`inferred-aim`). A kill is credited to the player's guns when the nose pointed at the victim within 1.5 km during the 2 s before death: within 5 degrees (3 to overrule a decent projectile match), or with usable trigger data, only while the trigger was down and within 10 degrees (5 to overrule). A `recorded-hit` credit, or a match that missed by under 50 m with high confidence, is never overruled. The rule exists because the player's standard gun rounds are not recorded. It was validated on early guns-only recordings.

## Missiles and bombs fired

`add_missiles.py` lists, per unit, the launches in `fire`. A **bomb** is a projectile that releases children: submunitions are named by their class (`SFFS_Child_Bomb`, `SOD_Child_Bomb`) and counted under the parent whose path they start on (within 60 m, in flight or ended up to 0.3 s earlier). Two or more make it one bomb, and the children are not counted as missiles. Other bombs released within 3 s form one drop. Gun rounds are deliberately not counted.

## Player trigger (type 68)

The player object carries type 68 records with a 4-byte payload: a first byte of 1 is a press and 0 a release (the other three bytes differ per recording; a bare `00000000` also appears at release). In recordings of M1, M2, M4 and M5 the presses and releases pair up and `attribute_kills.py` stores them as `playerFire.intervals`. One missile-armed M1 recording and the other missions do not follow the pattern, so no trigger data is used there.

## Player weapon selection (types 71 and 69)

A type 71 record with payload `04000000` is a press of the weapon-cycle button. Each has a type 69 record within 0.05 s whose payload is `001df547` ("D") or `0013f547` ("3"). Forward cycling runs standard → first special → second special → standard:

- With two specials the pattern is D, 3, 3: D selects the first special, the following 3s the second special and the standard weapon.
- With one special the pattern alternates D (special) and 3 (standard).

The sequence was checked by hand against one test recording, and only forward cycling has been examined. `add_missiles.py` uses it to set `missiles[].weapon` only for a player launch that has no [fire record](#fire-record-type-35). With two specials it names launches only when the whole sequence is regular; it was irregular in M23, M24, M25 and M27 (a skipped empty weapon is one possible cause). With one special the latest press names the weapon even if the sequence is irregular.

## Wingman weapons

A wingman carries the standard missile plus the preset pair in the header slot. A launch with a [fire record](#fire-record-type-35) takes its weapon from that. Without one, `add_missiles.py` names it only when one candidate remains: the standard missile locks within 2,000 m, an air-to-air special needs an aircraft target and a ground special a ground or ship target. The target is the unit nearest the projectile's last sample. Callsigns are not tied to slots; the wingmen present take the filled slots in object ID order, and a mission is skipped if the counts differ. All of this is inference.

## Escort UAVs, Moon 11

[Fire records](#fire-record-type-35) settle what these are: the UAVs of M26 and M29 fire a barrier pulse (`BP_wp_barrier_pulse_uavn_C`) and a swinging laser, one class against missiles and one against aircraft (`BP_SwingTLS_ForMSL_C`, `BP_SwingTLS_ForPlane_C`), and Moon 11's slugs are `BP_wp_eml_Nightmare_*`. The geometric patterns below were worked out before that, from small samples. Nothing in the export or viewer uses them. In M26 Moon 11 is the aircraft labelled `Unknown` (not yet identified in the mission), matched by the same projectile signature, so likely but not certain.

- **Railgun.** Slugs at 7,300–11,900 m/s fly 2.0–2.75 s, are sampled only 2–4 times and come in salvos of three about 0.3 s apart. Two speed families recur, about 11.3–11.9 km/s and 7.3–8.1 km/s (M29: 2:31.0, 3:52.2, 5:35.1, 5:52.6; M26: 12:19.1, 12:22.1, 12:39.7, and two at 9:54). Moon 11's missiles cap at 833 m/s like other non-player missiles but fly up to 13.5 s.
- **UAVs** (`ESCORT UAV` in M29, `UNKNOWN UAV` in M26) have no projectiles. Their state mask toggles between 67 and 75, which is bit 3.
- **Possible shield.** Missiles ending 25–60 m from a UAV: M29 41 cases (38 with bit 3 clear), M26 12 cases (8 clear).
- **Possible laser.** Missiles ending in mid-air before 7 s, at least 150 m from any unit and within 2 km of a UAV: M29 11 cases (8 with bit 3 set), M26 7 cases (7 set).
- **Possible meaning of bit 3:** clear means shield up, set means laser active. Not proven.
- **Hit records support interception.** Of 41 shield-like endings in M29, 38 have an unnamed code 102 [hit record](#hit-record-type-38); in M26, 8 of 10 examined do, as do all 7 laser-like endings there. M29's laser-like endings mostly hit scenery instead (12 of 14 examined), so that group is less clear. The endings were re-selected for this test, so counts differ slightly from the ones above.
- **Type 120** records exist only on Moon 11's child unit (M29, first 22 s) and on an X-40 nose unit's `LASER DESIGNATOR` child (M29, from about 7:39). The payload holds a constant triple and undecoded fields; any link to lasers is a guess.

## Sections (scene cuts)

Derived, not a native field. `detectSections` in `playback.mjs` finds times where the player's position jumps more than 2 km between samples less than 1 s apart (scene transitions: the player and wingmen teleport, scene-specific units spawn and others end). M29 has cuts at 458.9 s and 465.3 s. A `sections` array of start times in the replay JSON overrides detection. The viewer marks them on the timeline, offers previous and next section buttons, breaks trails and resets the dynamic camera.

## JSON interface, schema version 1

Root, written by `ac8_replay.py`: `schema="ac8-tactical-replay"`, `schemaVersion=1`, `source` (file name, SHA-256, `savedVersion`), `mission`, `duration` in seconds, `coordinates`, `units`, `events`, `healthEvents`, `rawUnitEvents`, `validation`, `warnings`.

Each unit has `id`, `classIndex` (legacy name for the label index), `flags`, `iconTypeCode`, `categoryCode`, `extraCodes`, `iconOffset`, `labelStringIndex`, `recordedLabel`, `iconType`, `isPlayer`, `isWingman`, `startTime` and `tracks`. Hand-added `displayName` and `nameSource` annotations are kept apart from the recorded label and are lost on re-export. `iconOffset` alone stays in centimeters. Track rows:

```text
position / relativePosition:     [seconds, x, y, z, stepIntoSample]
quaternion / relativeQuaternion: [seconds, x, y, z, w, stepIntoSample]
parent:                          [seconds, parentId, socketStringIndex, unknown16]
state:                           [seconds, rawBitMask]
```

`stepIntoSample=1` means hold the previous pose until this sample's time, then jump. Outside a track's time range the reference sampler clamps to the end points; use state and lifetime to decide visibility. Linear translation and shortest-arc SLERP are practical reference behavior, not proven identical to the game's.

`events` hold `t`, `unitId`, `type` (`destroyed` or `removed`), `source` and `confidence`; a destruction may add `position` and `recordTime`. `rawUnitEvents` hold `t`, `unitId`, `recordType` and `payloadHex`. `healthEvents` hold a correlated scalar value.

Added by the later scripts (inferred, except where a fire record supplies the value):

| Field | Script | Contents |
| --- | --- | --- |
| `events[].attacker` | `attribute_kills.py` | `unitId`, `weapon` (`missile`, `gun`, `bomb`, `collateral`), `weaponName` (such as `HPAA`; null without a fire record), `shooterSource` (`recorded` or `inferred`), `confidence`, and the evidence: `projectileId`, `missDistance`, `launchDistance`, `impactTime`, `secondsImpactToDeath`, or for aim and collateral credits `distance`, `angleOffNose`, `triggerDown`, `replacedMatch`, `afterVictimId`, `distanceToEarlierKill`, `secondsAfter`. A credit may carry `playerFiring`. |
| `playerFire` | `attribute_kills.py` | `unitId`, `intervals` `[[start, end]]`, `source`; absent without usable trigger data |
| `missiles` | `add_missiles.py` | `id`, `shooterId` (may be null), `t0`, `t1`, `track` `[[t, x, y, z]]`, `weapon` (absent only without a fire record or a loadout match) |
| `fire` | `add_missiles.py` | Per unit ID: `m` (missile launch times) and `b` (`[time, count]` per bomb or drop) |
| `playerLoadout` | `add_missiles.py` | `planeId`, `spwIds`, `slots`, `presses`, `cycleRegular` |
| `wingmanLoadouts` | `add_missiles.py` | `unitId`, `callsign`, `planeId`, `weapons` |

`round_export.py` rounds unit tracks (times to ms, positions to cm, quaternions to 4 decimals) and notes this in `warnings`.

## Native evidence anchors

For the inspected executable the preferred image base is `0x140000000`. Static addresses are build-specific, and some entry points jump to relocated bodies.

| Address | Observed function |
| --- | --- |
| 0x147836d80 | Replay buffer initialization, 96 MiB capacity |
| 0x147836e60 | Forward record allocation and packed record header |
| 0x1478374f0 | Root record and 2048-bucket table initialization |
| 0x147838a10 | Active object-table enumeration and debriefing flag selection |
| 0x14782e290 | Debriefing initialization calling enumeration |
| 0x147831390 | Debriefing unit initialization |
| 0x147833720 | Unit role selection; player flag and wingman category special case |
| 0x147848080 | Unit registration |
| 0x146df78a0 → 0x158daf5c0 | Debriefing decoder constructor; speeds default to 1, 3 and 6, subject to asset settings |

Relevant asset paths include `/Game/Maps/Menu/Briefing/PL_Debriefing`, `/Game/Blueprints/BriefingDebriefing/Debriefing/BP_DebriefingIcon`, `BP_DebriefingKillMarkManager`, `DA_BriefingDebriefingSettings` and `/Game/BriefingDebriefing/Common/Icon/Niagara/NS_DebriefingRibbon`. Native classes include `ALiveDebriefingDecoder` and `ALiveDebriefingUnitActor`.

## Open questions

- Absolute versus relative transform selection, parent socket transforms and icon offsets.
- Checkpoint and teleport variants, and native interpolation.
- The full state mask, scripted visibility and dynamic label changes.
- The name hash in `NamedHashToIDMap`.
- Channel 6, and record types 28, 37, 39 and 120.
- Map geometry alignment, native icon scaling, trail fade and camera behavior.

## Magnolia ESM range (estimated, 2026-12-02)

In two M28 recordings, standard player missiles show approximately 139 m/s^2
normal acceleration versus 360 m/s^2 on boosted launches. In the first recording,
boosted launches extend to 7.509 km horizontal distance from the first allied
E-767; the second E-767 is much farther away during those launches. In the second
recording, player missiles at 8.308 km and 8.499 km retain the normal acceleration
signature, including special missiles whose normal speed differs from MSL.
The viewer uses an estimated 8 km radius within this observed bracket.

This is an observational estimate, not a decoded native ESM field or a statistical
confidence interval. Launches are grouped by weapon and acceleration after launch;
short flights and steering-dependent speed estimates are not treated as proof of
an unboosted speed cap. Turning follows target demand, so the tracks do not yet
establish a separate maximum-turn-rate multiplier. Missile data primarily constrain the first
E-767. Both allied E-767s receive the shared estimated radius in M21 and M28;
each volume follows its own source and ends independently.

The UI draws a vertical cylinder with horizontal radius only, active between
source spawn and destruction. Its finite display height covers recorded flight
altitudes and does not imply a vertical gameplay restriction. The overlay is
included in video and wallpaper exports and can be disabled in Display Settings
(`--no-esm` for the Node video renderer).
