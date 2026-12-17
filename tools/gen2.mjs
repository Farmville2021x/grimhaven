// Generated from gen2.ts by stripping types. Edit gen2.ts, then rebuild.

                                              
                                            
                                                               
                                                                                             
                                                                                                                                                                                      
                                                                                                                                                                                                                                                            
                                                                                                                                          

const SW = "sword", DU = "dual", BO = "bow", MA = "magic", NE = "necro";
const T = (n        , t        , s       , w         )        => ({ n, t, s, w });
const K = (n        , t        , d        , s       , fresh         , w         )           => ({ n, t, d, s, w, fresh });
const MELEE = [SW, DU], PROJ = [BO, MA], SPELL = [MA, NE];

const REGIONS           = [
 { id: "knight", name: "Warrior", cls: "Warrior", home: true, angle: 0, wheels: 12, sizes: [6, 7, 8, 8],
   themes: [T("Sword Damage","+5% sword damage",{damage:0.05},SW), T("Sword Speed","+3% faster sword swings",{attackSpeed:0.03},SW), T("Toughness","+2% less damage taken",{damageTaken:-0.02}), T("Max Life","+12 max life",{maxLife:12}), T("Sword Reach","+4 sword reach",{range:4},SW), T("Recovery","+0.5 life regeneration per second outside town",{lifeRegen:0.5})],
   notables: [T("Shield Wall","Take 8% less damage. +20 max life.",{damageTaken:-0.08,maxLife:20}), T("Sweeping Arc","Sword swings are 27% wider.",{arc:0.27},SW), T("Second Wind","After a hit, life regeneration restarts after 2 seconds instead of 4.",{regenDelay:2}), T("Heavy Hand","+20% sword damage.",{damage:0.2},SW), T("Oathkeeper","+60 max life.",{maxLife:60}), T("Counterstrike","After you take a hit, your next sword swing deals 50% more damage.",{counterstrike:0.5},SW), T("Iron Skin","Take 4% less damage. +2 life regeneration outside town.",{damageTaken:-0.04,lifeRegen:2}), T("Warrior's Discipline","Sword swings are 8% faster. +20 max life.",{attackSpeed:0.08,maxLife:20},SW), T("Cleave","+10 units of sword reach and swings are 13% wider.",{range:10,arc:0.13},SW), T("Bulwark","Take 12% less damage while below 50% life.",{lowLifeDR:0.12}), T("Steadfast","+80 max life, but you move 3% slower.",{maxLife:80,moveSpeed:-0.03}), T("Warden's Vigil","+3 life regeneration per second outside town.",{lifeRegen:3}), T("Crushing Blows","+25% sword damage against enemies at full life.",{fullLifeDamage:0.25},SW), T("Rallying Cry","Each kill heals 6 life.",{lifeOnKill:6}), T("Blademaster","+15% sword damage and swings are 5% faster.",{damage:0.15,attackSpeed:0.05},SW), T("Unflinching","After a hit, life regeneration restarts after 0 seconds.",{regenDelay:0}), T("Stone Heart","Take 5% less damage. +30 max life.",{damageTaken:-0.05,maxLife:30})],
   keystones: [K("Immovable Oath","Take 35% less damage.","You move 15% slower and swing 10% slower.",{damageTaken:-0.35,moveSpeed:-0.15,attackSpeed:-0.1},false), K("Colossus","Your maximum life is doubled (+100% maximum life).","Move speed bonuses do nothing, and you move 10% slower.",{maxLifeMore:1.0,noMoveBonus:true,moveSpeed:-0.1},true), K("Vengeance Oath","Every enemy that hits you takes 200% of that damage back.","You take 10% more damage.",{thorns:2.0,damageTaken:0.1},true), K("Last Stand","Below 35% life you deal 100% more damage and take 30% less damage.","Outside town your life never regenerates above 50%.",{lowLifeDamage:1.0,lowLifeDR:0.3,regenCap:0.5},true)] },
 { id: "duelist", name: "Duelist", home: false, angle: 36, wheels: 6, sizes: [6, 7],
   themes: [T("Melee Damage","+4% sword and blade damage",{damage:0.04},MELEE), T("Melee Speed","+3% faster sword and blade attacks",{attackSpeed:0.03},MELEE), T("Max Life","+10 max life",{maxLife:10}), T("Melee Crit","+2% critical chance with swords and blades",{critChance:0.02},MELEE)],
   notables: [T("Quick Cuts","Sword and blade attacks are 10% faster.",{attackSpeed:0.1},MELEE), T("Battle Rhythm","Each hit gives +3% attack speed for 3 seconds, stacking 5 times.",{battleRhythm:0.03,battleRhythmMax:5,battleRhythmDuration:3},MELEE), T("Long Reach","+8 sword and blade reach.",{range:8},MELEE), T("Wounded Fury","+25% melee damage while below 50% life.",{lowLifeDamage:0.25},MELEE), T("Steel Resolve","+40 max life and take 5% less damage.",{maxLife:40,damageTaken:-0.05}), T("Tempered Edge","+12% sword and blade damage.",{damage:0.12},MELEE), T("Feint","6% chance to dodge a hit.",{dodge:0.06}), T("Duelist's Focus","+6% critical chance with swords and blades.",{critChance:0.06},MELEE), T("Crossguard","Take 6% less damage. +6% melee damage.",{damageTaken:-0.06,damage:0.06},MELEE)],
   keystones: [K("Glass Fencer","Sword and blade attacks are 25% faster.","Maximum life is 30% lower.",{attackSpeed:0.25,maxLifeMore:-0.3},false,MELEE), K("Twin Souls","Every sword bonus also works with blades, and every blade bonus with swords.","Maximum life is 15% lower.",{styleShare:true,maxLifeMore:-0.15},true)] },
 { id: "reaver", name: "Reaver", cls: "Reaver", home: true, angle: 72, wheels: 12, sizes: [6, 7, 8, 8],
   themes: [T("Blade Damage","+5% dual-blade damage",{damage:0.05},DU), T("Blade Speed","+3% faster blade attacks",{attackSpeed:0.03},DU), T("Swiftness","+2% move speed",{moveSpeed:0.02}), T("Bleeding","Blade hits bleed for +2 damage per second",{bleedDps:2,bleedDuration:3},DU), T("Blood Leech","Heal 0.4% of blade damage dealt",{lifeLeech:0.004},DU), T("Blade Crit","+2% critical chance with blades",{critChance:0.02},DU)],
   notables: [T("Flurry","Dual blades attack 12% faster.",{attackSpeed:0.12},DU), T("Bloody Edge","Heal 2% of the damage your blades deal.",{lifeLeech:0.02},DU), T("Executioner","+20% damage to enemies below 50% life.",{execute:0.2},DU), T("Relentless","+4% move speed and blade swings are 10% wider.",{moveSpeed:0.04,arc:0.1},DU), T("Razor's Kiss","+8% critical chance with blades.",{critChance:0.08},DU), T("Dervish","After a kill, +20% move speed for 3 seconds.",{killMoveSpeed:0.2,killMoveDuration:3}), T("Open Veins","Blade hits bleed for 4 damage per second for 4 seconds.",{bleedDps:4,bleedDuration:4},DU), T("Hemorrhage","Bleeding enemies take 15% more damage from you.",{bleedVuln:0.15},DU), T("Twin Fangs","+15% dual-blade damage.",{damage:0.15},DU), T("Quicksilver","+6% move speed.",{moveSpeed:0.06}), T("Red Mist","Blades attack 20% faster while you are below 50% life.",{lowLifeAttackSpeed:0.2},DU), T("Leech Lord","Heal 3% of blade damage dealt. +20 max life.",{lifeLeech:0.03,maxLife:20},DU), T("Cutthroat","Critical hits with blades deal 40% more damage.",{critMore:0.4},DU), T("Blur","8% chance to dodge a hit.",{dodge:0.08}), T("Savage Tempo","+8% blade damage and blades attack 8% faster.",{damage:0.08,attackSpeed:0.08},DU), T("Gash","Your bleeds deal +2 damage per second and last 6 seconds.",{bleedDps:2,bleedDuration:6},DU), T("Hunger","Blade kills restore 5 life.",{lifeOnKill:5},DU)],
   keystones: [K("Bloodthirst","Heal 4% of all damage you deal.","No passive life regeneration outside town.",{lifeLeechAll:0.04,noRegenOutside:true},false), K("Crimson Dance","Your bleeds stack without limit and deal 3 times as much damage.","Your blade hits themselves deal 40% less damage.",{bleedStacks:true,bleedMore:2.0,hitDamageLess:0.4},true,DU), K("Frenzy Engine","Each kill gives +10% attack speed for 6 seconds, stacking 10 times.","While any stack is active you lose 2% of your life every second.",{killFrenzy:0.1,killFrenzyMax:10,frenzyDrain:0.02},true), K("Executioner's Vow","Your hits instantly kill normal enemies below 20% life.","You deal 30% less damage to enemies above 50% life.",{cull:0.2,highLifeDamageLess:0.3},true)] },
 { id: "skirmisher", name: "Skirmisher", home: false, angle: 108, wheels: 6, sizes: [6, 7],
   themes: [T("Swiftness","+2% move speed",{moveSpeed:0.02}), T("Precision","+2% critical chance",{critChance:0.02}), T("Haste","+3% attack speed with any weapon",{attackSpeed:0.03}), T("Evasion","+1% chance to dodge a hit",{dodge:0.01})],
   notables: [T("Light Feet","+6% move speed.",{moveSpeed:0.06}), T("First Strike","+40% damage against enemies at full life.",{fullLifeDamage:0.4}), T("Hit and Run","+15% damage for 2 seconds after you were moving.",{hitAndRun:0.15,hitAndRunTime:2}), T("Keen Eyes","+8% critical chance.",{critChance:0.08}), T("Knife in the Dark","Critical hits deal 40% more damage.",{critMore:0.4}), T("Slippery","10% chance to dodge a hit.",{dodge:0.1}), T("Opportunist","+10% attack speed with any weapon.",{attackSpeed:0.1}), T("Fleet Hunter","After a kill, +15% move speed for 3 seconds.",{killMoveSpeed:0.15,killMoveDuration:3}), T("Ambush","+6% critical chance and +4% move speed.",{critChance:0.06,moveSpeed:0.04})],
   keystones: [K("Wind Runner","+25% move speed.","25% less damage after you have stood still for 0.25 seconds.",{moveSpeed:0.25,stillPenalty:0.25},false), K("Fated Strike","Every 4th attack is a guaranteed critical hit that deals 3 times normal damage.","You can never land a critical hit any other way.",{critEveryN:4,critMoreFated:2.0,noCrit:true},true)] },
 { id: "ranger", name: "Ranger", cls: "Ranger", home: true, angle: 144, wheels: 12, sizes: [6, 7, 8, 8],
   themes: [T("Bow Damage","+5% bow damage",{damage:0.05},BO), T("Draw Speed","+3% faster bow shots",{attackSpeed:0.03},BO), T("Arrow Speed","+6% arrow speed",{projectileSpeed:0.06},BO), T("Bow Range","+8 bow range",{range:8},BO), T("Evasion","+1% chance to dodge a hit",{dodge:0.01}), T("Swiftness","+2% move speed",{moveSpeed:0.02})],
   notables: [T("Steady Aim","+15% bow damage.",{damage:0.15},BO), T("Eagle Eye","+40 bow range and +10% arrow speed.",{range:40,projectileSpeed:0.1},BO), T("Quickdraw","Bow shots are 10% faster.",{attackSpeed:0.1},BO), T("Pinning Shot","Arrows slow enemies by 15% for 1.5 seconds.",{slow:0.15,slowDuration:1.5},BO), T("Piercing Arrows","25% chance for an arrow to pass through the first enemy.",{pierce:0.25},BO), T("Fleet Archer","+8% move speed while holding a bow.",{styledMoveSpeed:0.08},BO), T("Evasive Footwork","8% chance to dodge a hit.",{dodge:0.08}), T("Barbed Arrows","Arrows bleed for 3 damage per second for 3 seconds.",{bleedDps:3,bleedDuration:3},BO), T("Lethal Draw","+8% critical chance with bows.",{critChance:0.08},BO), T("Volley Training","+12% bow damage and shots are 5% faster.",{damage:0.12,attackSpeed:0.05},BO), T("Wind Reader","+20% arrow speed and +20 bow range.",{projectileSpeed:0.2,range:20},BO), T("Sharpshooter","+25% bow damage against targets over 200 units away.",{farDamage:0.25,farRange:200},BO), T("Camouflage","10% chance to dodge a hit and +3% move speed.",{dodge:0.1,moveSpeed:0.03}), T("Heartseeker","Critical hits with bows deal 40% more damage.",{critMore:0.4},BO), T("Trapper's Instinct","Arrows slow enemies by 25% for 1 second.",{slow:0.25,slowDuration:1},BO), T("Deep Quiver","+15% pierce chance and +10% bow damage.",{pierce:0.15,damage:0.1},BO), T("Survivalist","+40 max life and +2 life regeneration outside town.",{maxLife:40,lifeRegen:2})],
   keystones: [K("Deadeye","Arrows deal 40% more damage to targets farther than 200 units.","Arrows deal 40% less damage to targets closer than 100 units.",{farDamage:0.4,farRange:200,nearDamage:-0.4,nearRange:100},false,BO), K("Hunter's Focus","After you stand still for 1 second, you deal 50% more damage until you move.","You deal 25% less damage while moving.",{focusWait:1,focusDamage:0.5,movingDamageLess:0.25},true), K("Ghost Stalker","+40% chance to dodge a hit.","Your maximum life is halved (50% less).",{dodge:0.4,maxLifeMore:-0.5},true), K("Predator's Pace","Each kill gives +20% move speed and +20% damage for 4 seconds.","The bonus lasts 4 seconds, refreshes on a new kill, and does not stack. You deal 15% less damage while it is down.",{predatorDamage:0.2,predatorSpeed:0.2,predatorTime:4,predatorIdleLess:0.15},true)] },
 { id: "spellbow", name: "Spellbow", home: false, angle: 180, wheels: 6, sizes: [6, 7],
   themes: [T("Projectile Damage","+4% bow and magic damage",{damage:0.04},PROJ), T("Projectile Speed","+5% arrow and spell speed",{projectileSpeed:0.05},PROJ), T("Quick Hands","+2% faster shots and casts",{attackSpeed:0.02,castSpeed:0.02},PROJ), T("Far Reach","+6 bow and magic range",{range:6},PROJ)],
   notables: [T("Spellshot","+12% bow and magic damage.",{damage:0.12},PROJ), T("Flying Fire","+20% arrow and spell speed.",{projectileSpeed:0.2},PROJ), T("Long Sight","+30 range for bows and magic.",{range:30},PROJ), T("Quick Mind","Shots and casts are 8% faster.",{attackSpeed:0.08,castSpeed:0.08},PROJ), T("Ember Tips","Bow and magic hits burn for 4 damage per second for 3 seconds.",{burnDps:4,burnDuration:3},PROJ), T("Lucky Shot","10% chance for a shot or spell to deal double damage.",{doubleChance:0.1},PROJ), T("Runed Fletching","+6% critical chance with bows and magic.",{critChance:0.06},PROJ), T("Far Sight","+20% damage to targets over 200 units away.",{farDamage:0.2,farRange:200},PROJ), T("Arcane Draw","+10% bow and magic damage and +10% projectile speed.",{damage:0.1,projectileSpeed:0.1},PROJ)],
   keystones: [K("Lone Wolf","40% more damage and 20% less damage taken when no other player is within 400 units (about 12 tiles, close to one screen across on a small window).","You deal 30% less damage when another player is within that 400 units.",{loneDamage:0.4,loneDR:0.2,loneRange:400,packDamageLess:0.3},true), K("Mark of Doom","Your first hit on each enemy deals 3 times normal damage.","Every later hit on that enemy deals 20% less.",{markFirst:3,markLater:0.2},true)] },
 { id: "mage", name: "Mage", cls: "Mage", home: true, angle: 216, wheels: 12, sizes: [6, 7, 8, 8],
   themes: [T("Magic Damage","+5% magic damage",{damage:0.05},MA), T("Cast Speed","+3% faster casting",{castSpeed:0.03},MA), T("Burst Radius","+4% burst radius",{splashMore:0.04},MA), T("Burning","Magic hits burn for +1 damage per second",{burnDps:1,burnDuration:3},MA), T("Cast Range","+8 cast range",{range:8},MA), T("Max Life","+10 max life",{maxLife:10})],
   notables: [T("Ashen Power","+15% magic damage.",{damage:0.15},MA), T("Wide Blast","+25% burst radius.",{splashMore:0.25},MA), T("Quick Incantation","Casts are 10% faster.",{castSpeed:0.1},MA), T("Searing Burst","Bursts burn enemies for 3 damage per second for 3 seconds.",{burnDps:3,burnDuration:3},MA), T("Staff Mastery","+20% magic damage and +30 cast range.",{damage:0.2,range:30},MA), T("Arcane Ward","The first hit you take every 8 seconds deals 50% damage.",{arcaneWard:8}), T("Frostbite","Bursts slow enemies by 20% for 2 seconds.",{slow:0.2,slowDuration:2},MA), T("Static Charge","Bursts shock: shocked enemies take 10% more damage for 3 seconds.",{shockVuln:0.1},MA), T("Kindling","Your burns deal +3 damage per second and last 4 seconds.",{burnDps:3,burnDuration:4},MA), T("Overcharge","+25% magic damage, but casts are 5% slower.",{damage:0.25,castSpeed:-0.05},MA), T("Focused Mind","+8% critical chance with magic.",{critChance:0.08},MA), T("Pyromancer","+10% magic damage and +15% burst radius.",{damage:0.1,splashMore:0.15},MA), T("Cinder Storm","10% chance for a burst to deal double damage.",{doubleChance:0.1},MA), T("Scholar's Robes","+30 max life and take 4% less damage.",{maxLife:30,damageTaken:-0.04}), T("Combustion","Enemies killed by magic explode for 20% of their maximum life. Enemies within 56 units (about 2 tiles) take that damage.",{explodeOnKill:0.2},MA), T("Swift Sigils","Casts are 12% faster.",{castSpeed:0.12},MA), T("Farcaster","+40 cast range and +10% spell speed.",{range:40,projectileSpeed:0.1},MA)],
   keystones: [K("Cataclysm","+60% magic damage and +50% burst radius.","Casts take 40% longer.",{damage:0.6,splashMore:0.5,castSpeed:-0.4},false,MA), K("Pain Conduit","30% of the damage you take is stored, up to 100% of your maximum life, and added to your next hit.","You take 10% more damage.",{painStore:0.3,painCap:1,damageTaken:0.1},true), K("Unstable Power","Each hit deals a random amount from 50% to 200% of normal.","You cannot land a critical hit.",{unstableMin:0.5,unstableMax:2,noCrit:true},true), K("Glass Archon","Magic damage is doubled (+100% magic damage).","You take 50% more damage from everything.",{damage:1.0,damageTaken:0.5},true,MA)] },
 { id: "occultist", name: "Occultist", home: false, angle: 252, wheels: 6, sizes: [6, 7],
   themes: [T("Spell Damage","+4% magic and bone-bolt damage",{spellDamage:0.04},SPELL), T("Bone Bolts","+5% bone-bolt damage",{boltDamage:0.05},NE), T("Summoning","+3% faster skeleton summoning",{summonSpeed:0.03},NE), T("Minion Life","+5% skeleton life",{minionLife:0.05})],
   notables: [T("Dark Study","+10% magic and bone-bolt damage.",{spellDamage:0.1},SPELL), T("Siphon Soul","Kills with spells or bolts restore 5 life.",{lifeOnKillSpell:5},SPELL), T("Corpse Bloom","Enemies killed by magic or bolts explode for 30% of their maximum life. Enemies within 56 units (about 2 tiles) take that damage.",{explodeOnKill:0.3},SPELL), T("Binding Words","Skeletons are summoned 15% faster.",{summonSpeed:0.15},NE), T("Occult Focus","+12% spell damage and +4% skeleton damage.",{spellDamage:0.12,minionDamage:0.04},SPELL), T("Rite of Echoes","Bone bolts burst on impact and hit enemies within 24 units (about 1 tile).",{boltSplash:24},NE), T("Withering Curse","Enemies hit by your spells take 8% more damage from skeletons.",{witherVuln:0.08},SPELL), T("Grave Candle","+3 life regeneration outside town and +20 max life.",{lifeRegen:3,maxLife:20}), T("Reaper's Toll","Kills by your skeletons restore 3 life.",{minionLifeOnKill:3})],
   keystones: [K("Soul Conduit","Bone bolts and magic bursts deal 30% more damage.","Your skeletons are 40% weaker.",{damage:0.3,minionDamage:-0.4,minionLife:-0.4},false,SPELL), K("Soul Harvest","Each kill grants a Soul (max 10). Each Soul: +4% damage and 2% less damage taken.","You lose all Souls when a single hit deals more than 20% of your maximum life.",{soulDamage:0.04,soulDR:0.02,soulMax:10,soulBreak:0.2},true)] },
 { id: "necromancer", name: "Necromancer", cls: "Necromancer", home: true, angle: 288, wheels: 12, sizes: [6, 7, 8, 8],
   themes: [T("Minion Damage","+5% skeleton damage",{minionDamage:0.05}), T("Minion Life","+6% skeleton life",{minionLife:0.06}), T("Minion Speed","+3% skeleton speed",{minionSpeed:0.03}), T("Summoning","+3% faster skeleton summoning",{summonSpeed:0.03},NE), T("Bone Bolts","+5% bone-bolt damage",{boltDamage:0.05},NE), T("Hardened Bones","Skeletons take 3% less damage",{minionDamageTaken:-0.03})],
   notables: [T("Brittle Hosts","+15% skeleton life.",{minionLife:0.15}), T("Quick Summons","Skeletons are summoned 20% faster.",{summonSpeed:0.2},NE), T("Marrow Lord","+1 maximum skeleton.",{maxMinions:1}), T("Sharpened Bones","+25% skeleton damage and +10% skeleton speed.",{minionDamage:0.25,minionSpeed:0.1}), T("Bone Bolt Mastery","+25% bone-bolt damage and +30 bolt range.",{boltDamage:0.25,range:30},NE), T("Rattling Return","30% chance for a slain skeleton to rise again at once.",{minionRattle:0.3}), T("Ossuary","+1 maximum skeleton, but skeletons have 10% less life.",{maxMinions:1,minionLife:-0.1}), T("Grave Tithe","Skeletons take 15% less damage.",{minionDamageTaken:-0.15}), T("Bone Spear","30% chance for a bone bolt to pass through the first enemy.",{pierce:0.3},NE), T("Deathly Pace","Skeletons move 20% faster.",{minionSpeed:0.2}), T("Gravedigger","+20% skeleton damage.",{minionDamage:0.2}), T("Bonecaller","Skeletons are summoned 15% faster and have 10% more life.",{summonSpeed:0.15,minionLife:0.1},NE), T("Splintering Bolts","Bone bolts burst on impact and hit enemies within 20 units (about 1 tile).",{boltSplash:20},NE), T("Unholy Might","+15% skeleton damage and +15% skeleton life.",{minionDamage:0.15,minionLife:0.15}), T("Soul Tether","+1 life regeneration for each living skeleton.",{regenPerMinion:1}), T("Army of the Grave","+1 maximum skeleton, but summoning is 10% slower.",{maxMinions:1,summonSpeed:-0.1}), T("Dead Man's Shield","Take 8% less damage while a skeleton lives.",{sharedBurden:0.08})],
   keystones: [K("Withering Touch","Your hits apply wither. Each stack makes the enemy take 3% more damage, up to 10 stacks. Each stack lasts 4 seconds, and a new hit refreshes that timer.","Your hits deal 20% less damage.",{witherStack:0.03,witherMax:10,witherTime:4,hitDamageLess:0.2},true), K("Bone Ward","All your life becomes a bone ward that refills completely 3 seconds after you stop taking damage.","You can never heal any other way: no regeneration, no leech, no life on kill.",{boneWard:true,boneWardDelay:3,noHealing:true},true), K("Death's Echo","Enemies you kill explode for 25% of their maximum life. Enemies within 56 units (about 2 tiles) take that damage.","You take 10% more damage.",{killExplode:0.25,damageTaken:0.1},true), K("Deathless Pact","Damage you take is spread out over 4 seconds instead of landing all at once.","You cannot regenerate life while any of that damage is still coming in.",{deathlessPact:4},true)] },
 { id: "graveguard", name: "Grave Guard", home: false, angle: 324, wheels: 6, sizes: [6, 7],
   themes: [T("Minion Life","+5% skeleton life",{minionLife:0.05}), T("Max Life","+12 max life",{maxLife:12}), T("Melee Damage","+4% sword and blade damage",{damage:0.04},MELEE), T("Toughness","+2% less damage taken",{damageTaken:-0.02})],
   notables: [T("Graveplate","Skeletons take 15% less damage and you take 4% less.",{minionDamageTaken:-0.15,damageTaken:-0.04}), T("Shared Burden","Take 10% less damage while at least one skeleton lives.",{sharedBurden:0.1}), T("Marrow Transfer","Sword and blade kills restore 4 life.",{lifeOnKill:4},MELEE), T("Boneplate","+40 max life and +1 life regeneration per living skeleton.",{maxLife:40,regenPerMinion:1}), T("Grave Blade","+15% sword damage and +15% skeleton damage.",{damage:0.15,minionDamage:0.15},SW), T("Dread Presence","Enemies within 80 units deal 10% less damage.",{dreadAura:0.1,dreadRange:80}), T("Deathknight's Resolve","+60 max life.",{maxLife:60}), T("Rotting Touch","Sword and blade hits slow enemies by 10% for 1 second.",{slow:0.1,slowDuration:1},MELEE), T("Bone Bulwark","+25% skeleton life.",{minionLife:0.25})],
   keystones: [K("Death's Vanguard","Skeletons deal 40% more damage and have 40% more life.","Your own weapon hits deal 30% less damage.",{minionDamage:0.4,minionLife:0.4,weaponDamageLess:0.3},false), K("Bone Bargain","Once every 20 seconds, a skeleton dies in your place when a hit would kill you.","You can never have more than 1 skeleton.",{minionSacrifice:20,maxMinionsCap:1},true)] },
];
const HEART         = { id: "heart", name: "Heart", home: false, angle: 0, wheels: 6, sizes: [8],
  themes: [T("Max Life","+12 max life",{maxLife:12}), T("Recovery","+0.6 life regeneration per second outside town",{lifeRegen:0.6}), T("Swiftness","+2% move speed",{moveSpeed:0.02}), T("Toughness","+2% less damage taken",{damageTaken:-0.02})],
  notables: [T("Vital Spark","+40 max life.",{maxLife:40}), T("Traveler's Boots","+5% move speed.",{moveSpeed:0.05}), T("Scavenger","+10% experience from kills.",{xpBonus:0.1}), T("Cold Iron Skin","Take 5% less damage.",{damageTaken:-0.05}), T("Hearth Fire","+2 life regeneration per second outside town.",{lifeRegen:2}), T("Survivor's Grit","+30 max life and +1 life regeneration outside town.",{maxLife:30,lifeRegen:1}), T("Wanderer's Stride","+4% move speed and +20 max life.",{moveSpeed:0.04,maxLife:20}), T("Keen Mind","+5% experience and +3% damage with every weapon.",{xpBonus:0.05,damage:0.03}), T("Old Scars","+60 max life, but you move 2% slower.",{maxLife:60,moveSpeed:-0.02})],
  keystones: [K("Unyielding","Once every 60 seconds, a hit that would kill you leaves you at 1 life.","Maximum life is 20% lower.",{cheatDeath:60,maxLifeMore:-0.2},false), K("Fortune's Fool","+25% experience from kills.","You take 20% more damage.",{xpBonus:0.25,damageTaken:0.2},false), K("Momentum","Each second you keep hitting, your damage rises by 5%, up to +75%.","It resets after 2 seconds without a hit. While the bonus is above +50%, you take 10% more damage.",{momentum:0.05,momentumCap:0.75,momentumGap:2,momentumRisk:0.1,momentumRiskAt:0.5},true)] };
const CLASS_NAMES = ["Warrior", "Reaver", "Ranger", "Mage", "Necromancer"];

function rngOf(seed        )               {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const slug = (s        )         => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const polar = (deg        , r        )           => { const a = (deg * Math.PI) / 180; return [Math.sin(a) * r, -Math.cos(a) * r]; };

function buildTree() {
  const nodes = [];
  const layoutShapes = {};
  let clusterCount = 0;
  let seq = 0;
  const usedIds = new Set();

  const addNode = (o) => {
    const idx = nodes.length;
    let id = o.id || "n" + idx;
    if (usedIds.has(id)) id = id + "_" + idx;
    usedIds.add(id);
    nodes.push({
      idx,
      id,
      type: o.type,
      name: o.name || "",
      text: o.text || "",
      drawback: o.drawback || "",
      stats: o.stats || {},
      weaponStyle: o.weaponStyle,
      zone: o.zone,
      x: Math.round(o.x * 10) / 10,
      y: Math.round(o.y * 10) / 10,
      adj: [],
      wheel: o.wheel === undefined ? clusterCount : o.wheel,
      shape: o.shape || "",
    });
    return idx;
  };
  const link = (a, b) => {
    if (a === b || a < 0 || b < 0 || nodes[a].adj.includes(b)) return;
    nodes[a].adj.push(b);
    nodes[b].adj.push(a);
  };
  const slugId = (name) => {
    let id = slug(name);
    if (id === "warrior_s_discipline") id = "knight_s_discipline";
    if (usedIds.has(id)) id = id + "_key";
    return id;
  };

  const S = 50;
  const shapes = {
    spiral() {
      const pts = [[0, 0]];
      const edges = [];
      for (let i = 1; i <= 4; i++) {
        const a = i * 1.2;
        const rad = 30 + i * 32;
        pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
        edges.push([i - 1, i]);
      }
      return { pts, edges, root: 0, sockets: [4], leaves: [] };
    },
    fork(arms) {
      const pts = [[0, 0], [S, 0], [S * 2, 0]];
      const edges = [[0, 1], [1, 2]];
      const sockets = [2];
      const angs = arms >= 3 ? [-0.62, 0.62] : [0.7];
      for (const ang of angs) {
        let prev = 1;
        for (let i = 1; i <= 1; i++) {
          pts.push([S + Math.cos(ang) * S * i * 1.15, Math.sin(ang) * S * i * 1.15]);
          const idx = pts.length - 1;
          edges.push([prev, idx]);
          prev = idx;
        }
        sockets.push(prev);
      }
      return { pts, edges, root: 0, sockets, leaves: [] };
    },
    lightning() {
      const pts = [];
      const edges = [];
      for (let i = 0; i < 4; i++) {
        const y = i === 0 ? 0 : (i % 2 === 0 ? -92 : 92);
        pts.push([i * 64, y]);
        if (i) edges.push([i - 1, i]);
      }
      return { pts, edges, root: 0, sockets: [3], leaves: [] };
    },
    sword() {
      const G = 54;
      const pts = [
        [0, 0],
        [G * 0.55, 0],
        [G, 0],
        [G, -G * 0.62],
        [G, G * 0.62],
        [G * 2.15, 0],
        [G * 3.3, 0],
        [G * 4.45, 0],
      ];
      const edges = [[0, 1], [1, 2], [2, 3], [2, 4], [2, 5], [5, 6], [6, 7]];
      return { pts, edges, root: 0, sockets: [7], leaves: [3, 4] };
    },
    bow() {
      const pts = [];
      const edges = [];
      const n = 7;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        pts.push([Math.sin(t * Math.PI) * 118, -150 + t * 300]);
      }
      for (let i = 1; i < n; i++) edges.push([i - 1, i]);
      pts.push([0, 0]);
      const grip = pts.length - 1;
      edges.push([0, grip]);
      edges.push([grip, n - 1]);
      const belly = Math.floor(n / 2);
      pts.push([pts[belly][0] + 78, 0]);
      edges.push([belly, pts.length - 1]);
      return { pts, edges, root: grip, sockets: [pts.length - 1], leaves: [] };
    },
    staff() {
      const pts = [];
      const edges = [];
      for (let i = 0; i < 4; i++) {
        pts.push([i * 62, 0]);
        if (i) edges.push([i - 1, i]);
      }
      const top = 3;
      const orb = [];
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        pts.push([pts[top][0] + Math.cos(a) * 30, Math.sin(a) * 30]);
        orb.push(pts.length - 1);
      }
      for (let k = 0; k < 4; k++) edges.push([orb[k], orb[(k + 1) % 4]]);
      edges.push([top, orb[0]]);
      return { pts, edges, root: 0, sockets: [orb[1]], leaves: [] };
    },
    scythe() {
      const pts = [];
      const edges = [];
      for (let i = 0; i < 5; i++) {
        pts.push([i * 62, 0]);
        if (i) edges.push([i - 1, i]);
      }
      const curve = [[46, 48], [78, 102], [62, 156], [16, 188]];
      let prev = 4;
      for (const p of curve) {
        pts.push([pts[4][0] + p[0], p[1]]);
        edges.push([prev, pts.length - 1]);
        prev = pts.length - 1;
      }
      return { pts, edges, root: 0, sockets: [prev], leaves: [] };
    },
    twins() {
      const pts = [[0, 0]];
      const edges = [];
      const sockets = [];
      const leaves = [];
      const dirs = [[1, 1], [-1, -1], [1, -1], [-1, 1]];
      dirs.forEach((d, di) => {
        const len = Math.hypot(d[0], d[1]);
        let prev = 0;
        for (let i = 1; i <= 2; i++) {
          pts.push([(d[0] / len) * 58 * i, (d[1] / len) * 58 * i]);
          edges.push([prev, pts.length - 1]);
          prev = pts.length - 1;
        }
        if (di < 2) sockets.push(prev);
        else leaves.push(prev);
      });
      return { pts, edges, root: 0, sockets, leaves };
    },
    skull() {
      const pts = [];
      const edges = [];
      const c = 8;
      const rad = 74;
      const cx = 96;
      for (let i = 0; i < c; i++) {
        const a = -Math.PI / 2 + (i / c) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * rad, Math.sin(a) * rad]);
      }
      for (let i = 0; i < c; i++) edges.push([i, (i + 1) % c]);
      const eye = (ex, ey, host) => {
        const a = pts.length;
        const er = 16;
        for (let k = 0; k < 3; k++) {
          const t = (k / 3) * Math.PI * 2;
          pts.push([ex + Math.cos(t) * er, ey + Math.sin(t) * er]);
        }
        edges.push([a, a + 1], [a + 1, a + 2], [a + 2, a], [host, a]);
      };
      eye(cx - 24, -18, 7);
      eye(cx + 24, -18, 1);
      const bottom = 4;
      pts.push([pts[bottom][0], pts[bottom][1] + 48]);
      edges.push([bottom, pts.length - 1]);
      return { pts, edges, root: 0, sockets: [pts.length - 1], leaves: [] };
    },
  };

  const mix = {
    knight: ["sword", "spiral", "fork", "lightning", "scythe", "fork"],
    duelist: ["twins", "lightning", "fork", "sword", "spiral", "fork"],
    reaver: ["twins", "scythe", "fork", "lightning", "spiral", "fork"],
    skirmisher: ["lightning", "spiral", "fork", "lightning", "spiral", "fork"],
    ranger: ["bow", "lightning", "fork", "spiral", "bow", "fork"],
    spellbow: ["bow", "spiral", "fork", "lightning", "spiral", "fork"],
    mage: ["staff", "spiral", "fork", "lightning", "staff", "fork"],
    occultist: ["skull", "spiral", "fork", "scythe", "lightning", "fork"],
    necromancer: ["skull", "scythe", "fork", "spiral", "lightning", "fork"],
    graveguard: ["scythe", "skull", "fork", "sword", "spiral", "fork"],
    heart: ["spiral", "staff", "fork", "lightning", "spiral", "fork"],
  };
  const socketCount = (shape) => (shape === "fork3" ? 3 : shape === "fork" || shape === "twins" ? 2 : 1);
  const buildShape = (shape) => (shape === "fork" ? shapes.fork(2) : shape === "fork3" ? shapes.fork(3) : shapes[shape]());

  const groupsFor = (region) => {
    const tips = [
      ...region.keystones.map((data) => ({ kind: "keystone", data })),
      ...region.notables.map((data) => ({ kind: "notable", data })),
    ];
    const groups = [];
    const takeShape = (shape) => {
      const take = Math.min(socketCount(shape), tips.length);
      if (!take) return;
      const picked = tips.splice(0, take);
      groups.push({ shape, tips: picked, key: picked.some((tip) => tip.kind === "keystone") });
    };
    const pal = mix[region.id] || ["spiral", "lightning", "fork"];
    let cursor = 0;
    while (tips.length) {
      let shape = pal[cursor % pal.length];
      cursor += 1;
      if (socketCount(shape) > tips.length) shape = tips.length === 2 ? "twins" : "spiral";
      takeShape(shape);
    }
    return groups;
  };

  const homes = REGIONS.filter((region) => region.home);
  const startOf = new Map();
  homes.forEach((region) => {
    const [x, y] = polar(region.angle, 760);
    const idx = addNode({
      id: "start_" + region.id,
      type: "start",
      name: region.name + " start",
      text: "Class starting point. It costs nothing.",
      x, y, zone: REGIONS.indexOf(region),
      shape: "start",
    });
    startOf.set(region.id, idx);
  });

  const heartCore = addNode({
    id: "heart_core",
    type: "small",
    name: "The Heart",
    text: "+12 max life",
    stats: { maxLife: 12 },
    x: 0, y: 0, zone: -1,
    shape: "heart",
  });

  const clusters = [];
  const placeRegion = (region, ri, inner) => {
    const groups = groupsFor(region);
    groups.sort((a, b) => Number(a.key) - Number(b.key));
    const r0 = inner ? 240 : 980;
    const r1 = inner ? 520 : 1760;
    const cols = groups.length > 4 && !inner ? 2 : 1;
    const rows = Math.ceil(groups.length / cols);
    const angle = inner ? 0 : region.angle;
    groups.forEach((group, gi) => {
      const row = Math.floor(gi / cols);
      const col = gi % cols;
      const rr = r0 + ((row + 0.45) / rows) * (r1 - r0);
      const spread = inner ? 360 / groups.length : Math.min(15, (180 / Math.PI) * (240 / rr));
      const off = inner ? gi * spread : (col - (cols - 1) / 2) * spread;
      const a = ((inner ? off : angle + off) * Math.PI) / 180;
      const slot = {
        x: Math.sin(a) * rr,
        y: -Math.cos(a) * rr,
        ang: a,
      };
      const spec = buildShape(group.shape);
      const report = group.shape === "fork3" ? "fork" : group.shape;
      layoutShapes[report] = (layoutShapes[report] || 0) + 1;
      clusterCount += 1;
      const spin = group.shape === "twins" ? 0 : slot.ang;
      const made = spec.pts.map((p, i) => {
        const ux = Math.sin(spin);
        const uy = -Math.cos(spin);
        const vx = Math.cos(spin);
        const vy = Math.sin(spin);
        const theme = region.themes[(seq + i) % region.themes.length];
        seq += 1;
        return addNode({
          id: "c" + clusterCount + "_" + i,
          type: "small",
          name: theme.n,
          text: theme.t,
          stats: theme.s,
          weaponStyle: theme.w,
          x: slot.x + ux * p[0] + vx * p[1],
          y: slot.y + uy * p[0] + vy * p[1],
          zone: ri,
          shape: report,
        });
      });
      for (const [u, v] of spec.edges) link(made[u], made[v]);
      const sockets = [];
      group.tips.forEach((tip, ti) => {
        const at = made[spec.sockets[ti]];
        const prev = spec.sockets[ti] === 0 ? made[spec.sockets[ti]] : made[spec.edges.find((e) => e[1] === spec.sockets[ti])?.[0] ?? spec.sockets[ti]];
        const from = nodes[prev];
        const sock = nodes[at];
        let dx = sock.x - from.x;
        let dy = sock.y - from.y;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        const node = addNode({
          id: slugId(tip.data.n),
          type: tip.kind,
          name: tip.data.n,
          text: tip.data.t,
          drawback: tip.data.d || "",
          stats: tip.data.s,
          weaponStyle: tip.data.w,
          x: sock.x + dx * 58,
          y: sock.y + dy * 58,
          zone: ri,
          shape: report,
        });
        link(at, node);
        sockets.push({ at, node, dx, dy, kind: tip.kind });
      });
      clusters.push({
        root: made[spec.root],
        region: ri,
        home: region.home ? region.id : null,
        inner,
        key: group.key,
        sockets,
        x: slot.x,
        y: slot.y,
        r: rr,
      });
    });
  };

  REGIONS.forEach((region, ri) => placeRegion(region, ri, false));
  placeRegion(HEART, -1, true);

  let travelN = 0;
  const travelThemes = [
    { t: "+6 max life", s: { maxLife: 6 } },
    { t: "+1% damage with every weapon", s: { damage: 0.01 } },
  ];
  const chain = (a, b, zone) => {
    const A = nodes[a];
    const B = nodes[b];
    const gap = Math.hypot(A.x - B.x, A.y - B.y);
    const cnt = Math.max(0, Math.round(gap / 110) - 1);
    let prev = a;
    for (let i = 1; i <= cnt; i++) {
      const f = i / (cnt + 1);
      const theme = travelThemes[travelN % 2];
      travelN += 1;
      const id = addNode({
        id: "t" + travelN,
        type: "travel",
        name: "Path",
        text: theme.t,
        stats: theme.s,
        x: A.x + (B.x - A.x) * f,
        y: A.y + (B.y - A.y) * f,
        zone,
        shape: "travel",
      });
      link(prev, id);
      prev = id;
    }
    link(prev, b);
  };

  const byRegion = new Map();
  for (const cluster of clusters) {
    const list = byRegion.get(cluster.region) || [];
    list.push(cluster);
    byRegion.set(cluster.region, list);
  }
  const nearestHome = (regionIndex) => {
    if (regionIndex < 0) return homes[0].id;
    const region = REGIONS[regionIndex];
    if (region.home) return region.id;
    let best = homes[0];
    let bestD = Infinity;
    for (const home of homes) {
      const d = Math.abs(((region.angle - home.angle + 540) % 360) - 180);
      if (d < bestD) {
        bestD = d;
        best = home;
      }
    }
    return best.id;
  };

  for (const [ri, list] of byRegion) {
    if (ri < 0) {
      for (const cluster of list) chain(heartCore, cluster.root, -1);
      continue;
    }
    const anchor = startOf.get(nearestHome(ri));
    const pending = [...list];
    const linked = [anchor];
    while (pending.length) {
      let best = pending[0];
      let bestFrom = anchor;
      let bestD = Infinity;
      for (const cluster of pending) {
        const inward = linked.filter((from) => Math.hypot(nodes[from].x, nodes[from].y) <= cluster.r + 80);
        const pool = inward.length ? inward : linked;
        for (const from of pool) {
          const d = Math.hypot(nodes[from].x - cluster.x, nodes[from].y - cluster.y);
          if (d < bestD) {
            bestD = d;
            best = cluster;
            bestFrom = from;
          }
        }
      }
      chain(bestFrom, best.root, ri);
      linked.push(best.root);
      pending.splice(pending.indexOf(best), 1);
    }
  }
  for (const home of homes) chain(startOf.get(home.id), heartCore, REGIONS.indexOf(home));

  const graphDist = () => {
    const dist = new Array(nodes.length).fill(-1);
    const queue = [];
    for (const idx of startOf.values()) {
      dist[idx] = 0;
      queue.push(idx);
    }
    for (let head = 0; head < queue.length; head++) {
      for (const next of nodes[queue[head]].adj) {
        if (dist[next] >= 0) continue;
        dist[next] = dist[queue[head]] + 1;
        queue.push(next);
      }
    }
    return dist;
  };

  for (const cluster of clusters) {
    for (const socket of cluster.sockets) {
      if (socket.kind !== "keystone") continue;
      const dist = graphDist();
      const direct = dist[socket.at] + 1;
      let target = 20;
      for (const ch of nodes[socket.node].name) target += ch.charCodeAt(0);
      target = 20 + (target % 5);
      const room = 26 - direct;
      const fillers = direct >= 26 ? 0 : Math.min(Math.max(0, target - direct), room);
      if (!fillers) continue;
      let prev = socket.at;
      for (let i = 1; i <= fillers; i++) {
        const theme = (cluster.region < 0 ? HEART : REGIONS[cluster.region]).themes[i % (cluster.region < 0 ? HEART : REGIONS[cluster.region]).themes.length];
        const id = addNode({
          id: "kpad" + seq,
          type: "small",
          name: theme.n,
          text: theme.t,
          stats: theme.s,
          weaponStyle: theme.w,
          x: nodes[socket.at].x + socket.dx * 46 * i,
          y: nodes[socket.at].y + socket.dy * 46 * i,
          zone: cluster.region,
          shape: "spur",
        });
        seq += 1;
        link(prev, id);
        prev = id;
      }
      const tip = socket.node;
      const last = nodes[prev];
      nodes[tip].x = Math.round((last.x + socket.dx * 58) * 10) / 10;
      nodes[tip].y = Math.round((last.y + socket.dy * 58) * 10) / 10;
      const old = nodes[socket.at].adj.indexOf(tip);
      if (old >= 0) nodes[socket.at].adj.splice(old, 1);
      const back = nodes[tip].adj.indexOf(socket.at);
      if (back >= 0) nodes[tip].adj.splice(back, 1);
      link(prev, tip);
    }
  }

  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist >= 34) continue;
        const push = (34 - dist) * 0.35;
        dx /= dist;
        dy /= dist;
        if (a.type !== "start") {
          a.x -= dx * push;
          a.y -= dy * push;
        }
        if (b.type !== "start") {
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    }
  }
  for (const node of nodes) {
    node.x = Math.round(node.x * 10) / 10;
    node.y = Math.round(node.y * 10) / 10;
  }

  const starts = homes.map((region) => nodes.findIndex((node) => node.id === "start_" + region.id));
  let edgeCount = 0;
  for (const node of nodes) edgeCount += node.adj.length;
  const layout = {
    nodes: nodes.length,
    edges: edgeCount / 2,
    clusters: clusterCount,
    shapes: layoutShapes,
    travel: travelN,
  };
  return { nodes, wheels: [], starts, layout };
}

export { buildTree, REGIONS, HEART, CLASS_NAMES };
