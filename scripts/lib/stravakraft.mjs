// Krafttraining als Datei für Strava, mit jedem Satz. Das Format steht auf developers.strava.com/docs/uploads unter „JSON“.
// Übungen haben dort feste Kennungen. Passt keine zum Namen, bleiben die Sätze der Übung weg: Eine falsche wäre schlechter
import { K } from './daten.mjs';
import { versatz } from './strava.mjs';
import KENNUNGEN from './stravaliste.mjs';

// Was in einem Namen über Gerät, Griff und Haltung steht, deutsch oder englisch
const WIE = {
  kh: /kurzhantel|\bkh\b|dumbbell|\bdb\b/,
  sz: /\bsz\b|\bez\b/,
  lh: /langhantel|\blh\b|barbell/,
  kugel: /kettlebell|kugelhantel|\bkb\b/,
  smith: /multipresse|smith/,
  kabel: /kabel|cable|seilzug|\bseil\b|\brope\b/,
  masch: /maschine|(?<!smith )machine|gerät/,
  hilfe: { test: K.hilfe },
  ein: /einbeinig|einarmig|einseitig|\b1 (bein|arm)ig|\b(single|one)\b/,
  sitz: /sitz|seated/,
  steh: /steh|standing/,
  lieg: /\blieg|lying/,
  haeng: /häng|\bhang(ing)?\b/,
  schraeg: /schräg|incline/,
  negativ: /negativ|decline/,
  rueck: /rückwärts|umgekehrt|reverse/,
  seit: /(?<!\b(je|pro|jede|jeder|beide|each|per|both) )\b(seit|side)|lateral|schräg|oblique/, // „je Seite“ ist keine Richtung
  geh: /\bgeh|walking/,
  eng: /\beng|close|narrow/,
  breit: /\bbreit|\bweit|wide/,
  neutral: /neutral|parallel/,
  unter: /untergriff|underhand|reverse grip/,
  vor: /vorgebeugt|bent/,
  front: /front/,
  goblet: /goblet/,
  sumo: /sumo/,
  box: /\bbox\b/,
  ueber: /über ?kopf|overhead/,
  presse: /(?<!multi)press|drück/,
  bank: /\bbank|bench/,
  butterfly: /butterfl|pec.?deck/,
  zieh: /zieh|pull/,
  trizeps: /trizeps|tricep/
};
// [Muster, Kennung, genauere Kennung je Merkmal]. Die erste passende Zeile gilt, darin das erste Merkmal, das im Namen steht.
// Ohne Gerät im Namen steht auch dort keins, wenn Strava dafür eine Kennung hat
const UEBUNGEN = [
  /* Beine und Hüfte */
  [
    /rumän|romanian|\brdl/,
    'ROMANIAN_DEADLIFTS',
    { ein: 'SINGLE_LEG_ROMANIAN_DEADLIFTS', kh: 'DUMBBELL_ROMANIAN_DEADLIFTS', lh: 'BARBELL_ROMANIAN_DEADLIFT', kabel: 'CABLE_RDL' }
  ],
  [/(stiff|straight).*deadlift|gestreckt.*kreuzheb|kreuzheb.*gestreckt/, 'STRAIGHT_LEG_DEADLIFT', { lh: 'BARBELL_STRAIGHT_LEG_DEADLIFT' }],
  [/(trap|hex).?bar/, 'TRAP_BAR_DEADLIFT'],
  [
    /kreuzheb|deadlift/,
    'DEADLIFT_GENERIC',
    {
      ...{ sumo: 'SUMO_DEADLIFT', ein: 'SINGLE_LEG_ROMANIAN_DEADLIFTS', kh: 'DUMBBELL_DEADLIFT', kugel: 'KETTLEBELL_DEADLIFT' },
      lh: 'BARBELL_DEADLIFT'
    }
  ],
  [/(?<!leg )swing/, 'KETTLEBELL_SWING', { kh: 'SINGLE_ARM_DUMBBELL_SWING' }],
  [/pull.?through/, 'HIP_RAISE_GENERIC'],
  [/clam/, 'CLAMS'],
  [/bridge|brücke|beckenheb/, 'GLUTE_BRIDGE', { ein: 'SINGLE_LEG_GLUTE_BRIDGE' }],
  [
    /hip.?thrust|hüftstoß|hüftheb/,
    'HIP_THRUST',
    { ein: 'RAISED_LEG_HIP_THRUST', kh: 'DUMBBELL_HIP_THRUST', lh: 'BARBELL_HIP_THRUST', masch: 'MACHINE_HIP_THRUST' }
  ],
  [/glute.?ham/, 'GLUTE_HAM_RAISE'],
  [/glute|gesäß|hüftstreck|hip.?ext(?!ernal)/, 'HIP_RAISE_GENERIC', { kabel: 'CABLE_KICKBACK', masch: 'MACHINE_GLUTE_KICKBACK' }],
  [
    /waden|calf|calves/,
    'CALF_RAISE_GENERIC',
    { presse: 'MACHINE_CALF_PRESS', ein: 'SINGLE_LEG_STANDING_CALF_RAISE', sitz: 'SEATED_CALF_RAISE', steh: 'STANDING_CALF_RAISE' }
  ],
  [/schienbein|tibialis/, 'TIBIALIS_RAISE'],
  [/bulgar/, 'DUMBBELL_BULGARIAN_SPLIT_SQUATS', { lh: 'BARBELL_BULGARIAN_SPLIT_SQUAT' }],
  [/split.?(squat|kniebeug)/, 'STATIC_LUNGE', { kh: 'DUMBBELL_SPLIT_SQUAT', lh: 'BARBELL_SPLIT_SQUAT' }],
  [
    /ausfallschritt|lunge/,
    'LUNGE_GENERIC',
    {
      rueck: 'REVERSE_LUNGE',
      geh: 'WALKING_LUNGE',
      seit: 'SIDE_LUNGE',
      kugel: 'KETTLEBELL_LUNGE',
      smith: 'SMITH_MACHINE_LUNGE',
      lh: 'BARBELL_LUNGE'
    }
  ],
  [/step.?up/, 'STEP_UP', { lh: 'BARBELL_STEP_UP' }],
  [/wandsitz|wall.?sit/, 'WALL_SIT'],
  [/\bhack/, 'MACHINE_HACK_SQUAT'],
  [/beinpress|leg.?press/, 'LEG_PRESS', { ein: 'MACHINE_SINGLE_LEG_PRESS' }],
  [
    /kniebeug|squat/,
    'SQUAT_GENERIC',
    {
      ...{ front: 'BARBELL_FRONT_SQUAT', goblet: 'GOBLET_SQUAT', ueber: 'OVERHEAD_SQUAT', ein: 'PISTOL_SQUAT', sumo: 'SUMO_SQUAT' },
      ...{
        box: 'BARBELL_BOX_SQUAT',
        kh: 'DUMBBELL_SQUAT',
        kugel: 'KETTLEBELL_SQUAT',
        smith: 'SMITH_MACHINE_SQUAT',
        lh: 'BARBELL_BACK_SQUAT'
      }
    }
  ],
  [/(bein|knie).?streck|(leg|knee).?ext/, 'MACHINE_LEG_EXTENSION', { ein: 'MACHINE_SINGLE_LEG_QUAD_EXTENSION' }],
  [/nordic/, 'NORDIC_CURL'],
  [/bein.?(beug|curl)|leg.?curl|hamstring|\bham curl/, 'LEG_CURL_GENERIC', { sitz: 'MACHINE_LEG_CURL_SEATED', steh: 'STANDING_LEG_CURL' }],
  [/adduk|\badduct/, 'MACHINE_HIP_ADDUCTION', { kabel: 'STANDING_ADDUCTION' }],
  [/abduk|\babduct/, 'MACHINE_HIP_ABDUCTION', { kabel: 'CABLE_HIP_ABDUCTION' }],
  /* Schultern */
  [/face.?pull/, 'FACE_PULL'],
  [/vorgebeugt.*seith|seith.*vorgebeugt/, 'DUMBBELL_REAR_DELT_FLY'],
  [/^(?!.*(hüft|hip)).*(rotatoren|(außen|innen)rotation|(ex|in)ternal.?rotation)/, 'SHOULDER_STABILITY_GENERIC'],
  [
    /reverse.?(fl|butterfl|pec)|butterfly.?reverse|rear.?delt|hintere schulter/,
    'MACHINE_REAR_DELT_REVERSE_FLY',
    { kabel: 'CABLE_REAR_DELT_FLY', kh: 'DUMBBELL_REAR_DELT_FLY' }
  ],
  [/frontheb|front.?raise/, 'FRONT_RAISE'],
  [/seith|(lateral|side).?raise/, 'LATERAL_RAISE_GENERIC', { kabel: 'CABLE_LATERAL_RAISE' }],
  [/aufrecht\S* ruder|upright.?row/, 'BARBELL_UPRIGHT_ROW', { kabel: 'CABLE_UPRIGHT_ROW', kugel: 'KETTLEBELL_UPRIGHT_ROW' }],
  [/shrug|schulterheb|nackenheb/, 'SHRUG_GENERIC', { kh: 'DUMBBELL_SHRUG', lh: 'BARBELL_SHRUG' }],
  [/arnold/, 'ARNOLD_PRESS'],
  [
    /(schulter|nacken)(drück|press)|über ?kopfdrück|\bohp\b|(overhead|shoulder|military|push).?press/,
    'SHOULDER_PRESS_GENERIC',
    {
      ...{ kh: 'OVERHEAD_DUMBBELL_PRESS', smith: 'SMITH_MACHINE_OVERHEAD_PRESS', masch: 'MACHINE_SEATED_SHOULDER_PRESS' },
      lh: 'OVERHEAD_BARBELL_PRESS'
    }
  ],
  /* Rumpf */
  [/pallof/, 'PALLOF_PRESS'],
  [/seitstütz|(seit|side).*(plank|unterarmstütz)|(plank|unterarmstütz).*seit/, 'SIDE_PLANK'],
  [/plank|unterarmstütz/, 'PLANK_GENERIC'],
  [/dead.?bug|\bkäfer/, 'DEADBUG'],
  [/roll.?out|ab.?wheel|bauchroll/, 'AB_WHEEL_ROLLOUT', { lh: 'BARBELL_ROLLOUT' }],
  [/wood.?chop|holzhack/, 'CABLE_WOODCHOP'],
  [/twist/, 'RUSSIAN_TWIST'],
  [/knieheb|knee.?raise/, 'HANGING_KNEE_RAISE', { lieg: 'LYING_KNEE_RAISE' }],
  [/beinheb|leg.?raise|hanging.?raise/, 'LEG_RAISE_GENERIC', { haeng: 'HANGING_LEG_RAISE', lieg: 'LYING_STRAIGHT_LEG_RAISE' }],
  [
    /crunch|bauchpress/,
    'CRUNCH',
    { kabel: 'CABLE_CRUNCH', masch: 'AB_CRUNCH_MACHINE', rueck: 'REVERSE_CRUNCH', negativ: 'DECLINE_CRUNCH', seit: 'OBLIQUE_CRUNCH' }
  ],
  [/sit.?up/, 'SIT_UP_GENERIC'],
  [/rückenstreck|hyperext|back.?ext/, 'BACK_EXTENSION', { masch: 'MACHINE_BACK_EXTENSION' }],
  [/good.?morning/, 'GOOD_MORNING', { lh: 'BARBELL_GOOD_MORNING' }],
  [/bauch|\babs?\b|rumpf|\bcore\b|hollow|klappmesser/, 'CORE_GENERIC', { masch: 'AB_CRUNCH_MACHINE' }],
  /* Arme */
  [/stirndrück|skull|french/, 'SKULL_CRUSHER', { kh: 'DUMBBELL_SKULLCRUSHER' }],
  [/(trizeps|tricep).*kick/, 'DUMBBELL_KICKBACK'],
  [
    /(trizeps|tricep).*(über ?kopf|overhead)|overhead.*tricep/,
    'TRICEPS_EXTENSION_GENERIC',
    { kabel: 'CABLE_OVERHEAD_TRICEPS_EXTENSION', kh: 'OVERHEAD_DUMBBELL_TRICEPS_EXTENSION' }
  ],
  [/^(?!.*(\blat\b|straight)).*(push|press).?down/, 'CABLE_TRICEPS_PUSHDOWN'],
  [
    /trizeps(?!.*dip)|tricep(?!.*dip)/,
    'TRICEPS_EXTENSION_GENERIC',
    { kabel: 'CABLE_TRICEPS_PUSHDOWN', masch: 'MACHINE_TRICEP_EXTENSION', kh: 'OVERHEAD_DUMBBELL_TRICEPS_EXTENSION' }
  ],
  [/hammer.?curl/, 'DUMBBELL_HAMMER_CURL', { kabel: 'CABLE_HAMMER_CURL' }],
  [/preacher|scott/, 'EZ_BAR_PREACHER_CURL', { masch: 'PREACHER_CURL_MACHINE' }],
  [/konzentration|concentration/, 'CONCENTRATION_CURL'],
  [/handgelenk|wrist/, 'BARBELL_WRIST_CURL', { kh: 'DUMBBELL_WRIST_CURL' }],
  [
    /(?<!jefferson )curl|bizeps|bicep/,
    'CURL_GENERIC',
    {
      ...{ schraeg: 'INCLINE_DUMBBELL_BICEPS_CURL', kabel: 'CABLE_BICEPS_CURL', masch: 'MACHINE_BICEP_CURL' },
      ...{ kugel: 'KETTLEBELL_BICEPS_CURL', kh: 'STANDING_DUMBBELL_BICEPS_CURL', sz: 'STANDING_EZ_BAR_BICEPS_CURL' },
      lh: 'BARBELL_BICEPS_CURL'
    }
  ],
  /* Brust */
  [/\beng\S* bank|bank.*\beng\b|close.?grip.*(bench|press)/, 'CLOSE_GRIP_BARBELL_BENCH_PRESS', { kh: 'CLOSE_GRIP_DUMBBELL_CHEST_PRESS' }],
  [
    /(?<!hip )dips?\b|beugestütz/,
    'CHEST_DIP',
    { hilfe: 'ASSISTED_CHEST_DIP', masch: 'SEATED_DIP_MACHINE', bank: 'BENCH_DIP', trizeps: 'TRICEP_DIP' }
  ],
  [
    /fliegend|\bfl(y|ies|ye)|butterfl|pec.?deck|cross.?over/,
    'FLYE_GENERIC',
    {
      ...{ butterfly: 'PEC_DECK_BUTTERFLY', kabel: 'CABLE_CROSSOVER', masch: 'MACHINE_CHEST_FLY', schraeg: 'INCLINE_DUMBBELL_FLYE' },
      kh: 'DUMBBELL_FLYE'
    }
  ],
  [/liegestütz|push.?up/, 'PUSH_UP_GENERIC', { negativ: 'DECLINE_PUSH_UP', schraeg: 'INCLINE_PUSH_UP' }],
  [/floor.?press/, 'FLOOR_BENCH_PRESS', { kh: 'DUMBBELL_FLOOR_PRESS', lh: 'BARBELL_FLOOR_PRESS' }],
  [/brustpress|chest.?press/, 'CHEST_PRESS', { schraeg: 'MACHINE_INCLINE_CHEST_PRESS', masch: 'MACHINE_CHEST_PRESS' }],
  [
    /(negativ|decline).*(bank|bench|press|drück)|(bank|bench).*(negativ|decline)/,
    'BENCH_PRESS_GENERIC',
    { kh: 'DECLINE_DUMBBELL_BENCH_PRESS', masch: 'MACHINE_DECLINE_BENCH_PRESS' }
  ],
  [
    /schräg.*(bank|drück)|incline.*(bench|press)/,
    'INCLINE_BARBELL_BENCH_PRESS',
    { kh: 'INCLINE_DUMBBELL_BENCH_PRESS', smith: 'SMITH_MACHINE_INCLINE_BENCH_PRESS', masch: 'MACHINE_INCLINE_CHEST_PRESS' }
  ],
  [
    /bankdrück|bench.?press/,
    'BENCH_PRESS_GENERIC',
    { kh: 'DUMBBELL_BENCH_PRESS', lh: 'BARBELL_BENCH_PRESS', masch: 'MACHINE_CHEST_PRESS' }
  ],
  /* Rücken */
  [/überz(ug|üg)|pullover/, 'DUMBBELL_PULLOVER', { kabel: 'STRAIGHT_ARM_PULLDOWN', masch: 'MACHINE_PULLOVER' }],
  [/straight.?arm/, 'STRAIGHT_ARM_PULLDOWN'],
  [
    /klimmz|(chin|pull).?up/,
    'PULL_UP_GENERIC',
    { hilfe: 'MACHINE_ASSISTED_PULL_UP', breit: 'WIDE_PULL_UP', neutral: 'NEUTRAL_GRIP_PULL_UP', eng: 'CLOSE_GRIP_CHIN_UP' }
  ],
  [
    /lat.?(zug|zieh|pull)|pull.?down/,
    'LAT_PULLDOWN',
    {
      ...{ ein: 'SINGLE_ARM_LAT_PULLDOWN', unter: 'UNDERHAND_LAT_PULLDOWN', neutral: 'NEUTRAL_GRIP_LAT_PULLDOWN' },
      eng: 'CABLE_LAT_PULLDOWN_CLOSE_GRIP'
    }
  ],
  [/rudergerät|ruderergo|^rowing$/, 'ROWING_MACHINE'],
  [/\bt.?bar\b/, 'T_BAR_ROW'],
  [
    /ruder|\brow/,
    'ROW_GENERIC',
    {
      ...{ kh: 'DUMBBELL_ROW', kugel: 'KETTLEBELL_ROW', smith: 'SMITH_MACHINE_ROW', kabel: 'SEATED_CABLE_ROW' },
      ...{ masch: 'MACHINE_SEATED_ROW', unter: 'REVERSE_GRIP_BARBELL_ROW', lh: 'BENT_OVER_BARBELL_ROW', vor: 'BENT_OVER_ROW' },
      rueck: 'INVERTED_ROW'
    }
  ],
  /* Ganzer Körper */
  [/umsetzen|reißen|\bclean|snatch|\bjerk/, 'OLYMPIC_LIFT_GENERIC'],
  [/farmer/, 'FARMERS_WALK'],
  [/schlitten|sled/, 'SLED_PUSH', { zieh: 'SLED_PULL' }],
  [/seilspring|jump.?rope/, 'JUMP_ROPE']
];
// Englische Namen, wie Strava sie zeigt, passen Wort für Wort, egal in welcher Reihenfolge und Zahl: „Bench Press (Barbell)“
const worte = k =>
    k
      .split(' ')
      .map(w => w.replace(/([^s])s$/, '$1'))
      .filter(w => w !== 'generic')
      .sort()
      .join(' '),
  GENAU = new Map(KENNUNGEN.map(x => [worte(K.key(x)), x]));
GENAU.delete('extension leg'); // meint dort eine Übung für den Bauch, nicht den Beinstrecker

// Kennung bei Strava, '' wenn keine passt
export function kennung(name) {
  const k = K.key(name),
    genau = GENAU.get(worte(k));
  if (genau) return genau;
  const [, sonst = '', je = {}] = UEBUNGEN.find(r => r[0].test(k)) || [];
  return je[Object.keys(je).find(m => WIE[m].test(k))] || sonst;
}
// Ergebnis: { roh, art, ohne }. ohne: Übungen, die Strava nicht kennt. Kennt es keine davon, fehlt roh. namen: siehe K.namen
export function kraftdatei(a, namen) {
  const ohne = [],
    sets = [];
  for (const [{ n, s }] of K.verlauf([a], namen, true).values()) {
    const exercise_type = kennung(n);
    if (!exercise_type) ohne.push(n);
    else
      for (const [kg, r] of s.filter(x => Math.round(x[1]) > 0))
        sets.push({
          ...{ exercise_type, [K.zeit(n) ? 'duration' : 'repetitions']: Math.round(r) },
          ...(kg > 0 && !K.hilfe(n) ? { weight: kg } : {}) // bei Unterstützung wäre es das Gewicht der Hilfe
        });
  }
  if (!sets.length) return { ohne };
  const ab = versatz(a.date, a.start),
    start_time = new Date(Date.parse(`${a.date}T${a.start}:00Z`) - ab * 1000).toISOString().replace('.000', '');
  return {
    ohne,
    art: 'json',
    roh: JSON.stringify({ version: '1.0', start_time, utc_offset: ab, elapsed_time: Math.round(a.el || a.sec), sets })
  };
}
