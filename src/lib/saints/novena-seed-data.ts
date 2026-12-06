import { DEFAULT_NOVENA_CLOSING, deduplicatePrayerSlugs } from '@/lib/saints/schemas';
import {
  SEED_SAINTS,
  type SeedSaintNovena,
  type SeedSaintPrayer,
} from '@/lib/saints/seed-data';
import type { NovenaDayEntry } from '@/lib/supabase/database.types';

export interface SeedStandaloneNovena {
  slug: string;
  title: string;
  subtitle: string | null;
  whenPrayed: string | null;
  opening: string[];
  closing: string[];
  invocation: string;
  days: NovenaDayEntry[];
  sortOrder: number;
}

const DEFAULT_CLOSING: string[] = [DEFAULT_NOVENA_CLOSING];

function getSeedSaintBySlug(slug: string) {
  const match = SEED_SAINTS.find((saint) => saint.slug === slug);
  if (!match) {
    throw new Error(`Expected bundled seed saint "${slug}" to exist.`);
  }
  return match;
}

const SEED_JOSEPH = getSeedSaintBySlug('joseph');
const SEED_ANTHONY = getSeedSaintBySlug('anthony');
const SEED_PADRE_PIO = getSeedSaintBySlug('padre-pio');
const SEED_THERESE = getSeedSaintBySlug('therese');
const SEED_FRANCIS = getSeedSaintBySlug('francis');

/**
 * Five core standalone 9-day Catholic novenas seeded into `public.standalone_novenas`.
 */
export const SEED_STANDALONE_NOVENAS: readonly SeedStandaloneNovena[] = [
  {
    slug: 'sacred-heart-of-jesus',
    title: 'Novena to the Sacred Heart of Jesus',
    subtitle: 'Confidence in the merciful heart of Christ',
    whenPrayed: 'Traditionally prayed in the nine days before the Solemnity of the Sacred Heart, or any nine days.',
    sortOrder: 1,
    opening: [
      'O my Jesus, you have said: “Truly I say to you, ask and you will receive, seek and you will find, knock and it will be opened to you.” Behold, I knock, I seek, and I ask for the grace of my intention.',
      '(Mention your intention.)',
      'Sacred Heart of Jesus, I place all my trust in you. Amen.',
    ],
    closing: [
      'O Sacred Heart of Jesus, for whom it is impossible not to have compassion on the afflicted, have pity on us sinners and grant us the grace which we ask of you, through the Sorrowful and Immaculate Heart of Mary, your tender Mother and ours.',
      DEFAULT_NOVENA_CLOSING,
    ],
    invocation: 'Sacred Heart of Jesus, I place all my trust in you.',
    days: [
      {
        theme: 'Heart of Burning Love',
        text: 'Jesus reveals his heart pierced for our salvation. Ask for the grace to believe deeply in his personal love for you and your family.',
      },
      {
        theme: 'Meek and Humble of Heart',
        text: '“Learn from me, for I am gentle and humble of heart.” Ask Christ to quiet pride, anger, and restlessness within your heart.',
      },
      {
        theme: 'Refuge of the Weary',
        text: '“Come to me, all you who labour and are burdened, and I will give you rest.” Place every hidden fatigue and anxiety into his hands.',
      },
      {
        theme: 'Fountain of Mercy',
        text: 'Blood and water flowed from the pierced side of Christ on Calvary. Ask for healing of past wounds and the courage to forgive freely.',
      },
      {
        theme: 'Heart Present in the Eucharist',
        text: 'The same Heart that beat in Nazareth dwells truly in the Blessed Sacrament. Pray for a deeper hunger for Mass and quiet adoration.',
      },
      {
        theme: 'Reparation and Gratitude',
        text: 'Offer today’s small sacrifices, patience, and prayers in love for all the times the goodness of God is forgotten or ignored.',
      },
      {
        theme: 'Compassion for the Suffering',
        text: 'The Heart of Jesus was moved with pity for the sick, the grieving, and the lonely. Lift up everyone in need of comfort today.',
      },
      {
        theme: 'Strength in Trial',
        text: 'In Gethsemane Christ prayed, “Not my will, but yours be done.” Ask for steady fidelity when answers seem slow in coming.',
      },
      {
        theme: 'King and Centre of All Hearts',
        text: 'Entrust your home, your work, and your future to the Sacred Heart of Jesus, asking that his peace may reign in your family.',
      },
    ],
  },
  {
    slug: 'holy-spirit',
    title: 'Novena to the Holy Spirit',
    subtitle: 'The original nine-day prayer of the Church before Pentecost',
    whenPrayed: 'Traditionally prayed between Ascension Thursday and Pentecost, or whenever seeking guidance.',
    sortOrder: 2,
    opening: [
      'Come, Holy Spirit, fill the hearts of your faithful and kindle in them the fire of your love. Send forth your Spirit and they shall be created, and you shall renew the face of the earth.',
      '(Mention your intention.)',
      'O God, who by the light of the Holy Spirit instructed the hearts of the faithful, grant that in the same Spirit we may be truly wise and ever rejoice in his consolation. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Come, Holy Spirit, renew our hearts.',
    days: [
      {
        theme: 'The Promise of the Father',
        text: 'Like Mary and the Apostles gathered in the Upper Room, wait in quiet hope for the Advocate whom Jesus promised to send.',
      },
      {
        theme: 'The Gift of Fear of the Lord',
        text: 'Ask for holy reverence and awe before God—not servile fear, but a child’s love that dreads offending a good Father.',
      },
      {
        theme: 'The Gift of Piety',
        text: 'Pray for an affectionate, loyal heart toward God as Father and toward every neighbour as a brother or sister in Christ.',
      },
      {
        theme: 'The Gift of Fortitude',
        text: 'Ask for quiet, steadfast courage to persevere in doing good, even when life feels heavy or opposition arises.',
      },
      {
        theme: 'The Gift of Knowledge',
        text: 'Ask the Spirit to help you see earthly things in the light of eternity, valuing what truly lasts.',
      },
      {
        theme: 'The Gift of Understanding',
        text: 'Pray for deeper insight into Scripture, the sacraments, and the hidden ways God is already working in your life.',
      },
      {
        theme: 'The Gift of Counsel',
        text: 'In decisions large and small, ask the Spirit for right judgement, prudence, and clarity of conscience.',
      },
      {
        theme: 'The Gift of Wisdom',
        text: 'Ask for a taste for the things of God, so that love of Christ shapes your daily thoughts, speech, and priorities.',
      },
      {
        theme: 'The Fruits of the Spirit',
        text: 'Pray that love, joy, peace, patience, kindness, goodness, faithfulness, gentleness, and self-control may grow abundantly in your home.',
      },
    ],
  },
  {
    slug: 'divine-mercy',
    title: 'Divine Mercy Novena',
    subtitle: 'Nine days of prayer for all humanity entrusted to Christ’s mercy',
    whenPrayed: 'Traditionally prayed from Good Friday through the Saturday before Divine Mercy Sunday, or any nine days.',
    sortOrder: 3,
    opening: [
      'Most Merciful Jesus, whose very nature is to have compassion on us and to forgive us, do not look upon our sins but upon our trust in your infinite goodness.',
      '(Mention your intention.)',
      'Receive us all into the abode of your Most Compassionate Heart, and never let us escape from it. Amen.',
    ],
    closing: [
      'Eternal Father, turn your merciful gaze upon us and upon all those for whom we pray today, for the sake of the sorrowful Passion of your Son, Jesus Christ. Amen.',
      'Pray one Our Father, one Hail Mary and one Glory Be (or the Chaplet of Divine Mercy).',
    ],
    invocation: 'Jesus, I trust in you.',
    days: [
      {
        theme: 'All Mankind, Especially Sinners',
        text: 'Today bring to the Heart of Jesus all humanity and especially sinners. Ask that no one may despair of God’s mercy.',
      },
      {
        theme: 'Priests and Religious',
        text: 'Pray for the souls of priests, deacons, and consecrated religious, that God may strengthen them to serve with fidelity and joy.',
      },
      {
        theme: 'All Devout and Faithful Souls',
        text: 'Offer prayers for those who strive each day to walk faithfully with Christ, that they may persevere in charity and humility.',
      },
      {
        theme: 'Those Who Do Not Yet Believe',
        text: 'Bring before Jesus those who do not yet know him or who struggle with unbelief, asking that the light of grace may reach them.',
      },
      {
        theme: 'Separated Christian Brothers and Sisters',
        text: 'Pray for Christian unity, healing of divisions, and mutual charity among all who are baptised in the name of Christ.',
      },
      {
        theme: 'The Meek, the Humble, and Little Children',
        text: 'Entrust children and all humble, gentle souls to the Heart of Jesus, asking that they be protected and kept close to God.',
      },
      {
        theme: 'Those Who Venerate Christ’s Mercy',
        text: 'Pray for all who honour Divine Mercy and practise the corporal and spiritual works of mercy toward the vulnerable.',
      },
      {
        theme: 'The Souls in Purgatory',
        text: 'Remember the faithful departed, especially family members and those with no one to pray for them, asking God to grant them eternal rest.',
      },
      {
        theme: 'Souls Who Have Grown Lukewarm',
        text: 'Ask Jesus to rekindle the fire of love in weary, discouraged, or lukewarm hearts—beginning with our own.',
      },
    ],
  },
  {
    slug: 'novena-of-surrender',
    title: 'Novena of Surrender to Jesus',
    subtitle: 'Nine days of letting go of worry and trusting God’s providence',
    whenPrayed: 'Prayed whenever facing uncertainty, illness, family worry, or difficult decisions.',
    sortOrder: 4,
    opening: [
      'Lord Jesus, I place my anxieties, my plans, and the people I love entirely into your hands. Where my own strength ends, your loving providence begins.',
      '(Mention your intention.)',
      'O Jesus, I surrender myself to you; take care of everything. Amen.',
    ],
    closing: [
      '(Repeat quietly ten times, or once with full attention:)',
      'O Jesus, I surrender myself to you; take care of everything.',
      DEFAULT_NOVENA_CLOSING,
    ],
    invocation: 'O Jesus, I surrender myself to you; take care of everything.',
    days: [
      {
        theme: 'Laying Down Worry',
        text: 'Why confuse yourself by worrying? Close the eyes of your soul to restless calculation and hand today’s burden directly to Jesus.',
      },
      {
        theme: 'Choosing Peaceful Abandonment',
        text: 'Surrender is not giving up in despair; it is resting like a child in a father’s arms, trusting that God sees further than we can.',
      },
      {
        theme: 'Letting God Act',
        text: 'When we anxiously try to force every outcome ourselves, we grow exhausted. Step back in prayer and invite Christ to work in his time.',
      },
      {
        theme: 'Peace in the Middle of the Storm',
        text: 'Remember Jesus asleep in the boat on the Sea of Galilee. Even when the winds feel loud, he is present with you in the same boat.',
      },
      {
        theme: 'Trusting Beyond Our Plans',
        text: 'God’s answers are often deeper and wiser than the solutions we imagine. Offer your preferred outcome with open hands.',
      },
      {
        theme: 'Calm in Sleepless Hours',
        text: 'When troubles keep returning to mind, answer each anxious thought with one simple line of trust: Jesus, you take care of this.',
      },
      {
        theme: 'Praying Without Dictating',
        text: 'Bring your whole heart honestly to God, then allow him to heal and arrange what you cannot see.',
      },
      {
        theme: 'Walking One Step at a Time',
        text: 'Do the small, faithful duty right in front of you today, and leave tomorrow’s unknown weight in Christ’s keeping.',
      },
      {
        theme: 'Gratitude in Advance',
        text: 'Thank Jesus today for his faithfulness—past, present, and future—and ask Mary, Mother of Trust, to guard your peace.',
      },
    ],
  },
  {
    slug: 'our-lady-of-perpetual-help',
    title: 'Novena to Our Lady of Perpetual Help',
    subtitle: 'Filial confidence in Mary, Mother of Christ and our constant helper',
    whenPrayed: 'Traditionally prayed across nine Wednesdays, before June 27, or any nine days.',
    sortOrder: 5,
    opening: [
      'Mother of Perpetual Help, with the greatest confidence we come before your holy picture to beseech your intercession. You see our wounds, our fears, and the needs of those we carry in our hearts.',
      '(Mention your intention.)',
      'Obtain for us from your divine Son the grace we ask, if it be according to his holy will, and a heart always faithful to him. Amen.',
    ],
    closing: [
      'Remember, O most gracious Virgin Mary, that never was it known that anyone who fled to your protection was left unaided. Hear and answer us, Mother of Perpetual Help. Amen.',
      DEFAULT_NOVENA_CLOSING,
    ],
    invocation: 'Mother of Perpetual Help, pray for us.',
    days: [
      {
        theme: 'Mother of the Redeemer',
        text: 'In the icon, the Child Jesus clings to Mary’s hand while looking toward the instruments of his Passion. Place your hand in hers today.',
      },
      {
        theme: 'Help in Daily Anxiety',
        text: 'Bring to Mary the ordinary pressures of work, finances, and family responsibility, asking for steady peace and clear judgement.',
      },
      {
        theme: 'Comfort for the Sick',
        text: 'Pray for all who suffer in body or mind, and for doctors, nurses, and family caregivers who watch beside them.',
      },
      {
        theme: 'Guardian of Families',
        text: 'Ask Our Lady of Perpetual Help to watch over marriages, parents, children, and elderly relatives, healing any distance or misunderstanding.',
      },
      {
        theme: 'Strength Against Temptation',
        text: 'Ask Mary for purity of heart, honesty in speech, and swift grace whenever weakness or discouragement draws near.',
      },
      {
        theme: 'Model of Faithful Listening',
        text: 'Mary kept all things, pondering them in her heart. Ask for quiet patience to listen to God’s word before reacting.',
      },
      {
        theme: 'Companion in Grief and Loss',
        text: 'Mary stood faithfully beneath the Cross. Entrust to her maternal care all who mourn, and all who feel forgotten or alone.',
      },
      {
        theme: 'Leading Us to Jesus',
        text: 'Mary’s hand always points to her Son. Ask her to deepen your love for Jesus in the Eucharist and in the poor.',
      },
      {
        theme: 'Perpetual Gratitude',
        text: 'Thank God for every grace received during these nine days, and entrust the days ahead to the unfailing intercession of Mary.',
      },
    ],
  },
];

/**
 * Curated 9-day novenas keyed by canonical saint slug (18 major saints & Marian titles).
 */
export const CURATED_SAINT_NOVENAS: Readonly<Record<string, SeedSaintNovena>> = {
  joseph: SEED_JOSEPH.novena,
  anthony: SEED_ANTHONY.novena,
  'padre-pio': SEED_PADRE_PIO.novena,
  therese: SEED_THERESE.novena,
  francis: SEED_FRANCIS.novena,
  'jude-thaddeus': {
    title: 'Novena to Saint Jude Thaddeus',
    whenPrayed: 'Traditionally prayed October 19–27, or in difficult and urgent needs.',
    opening: [
      'Most holy Apostle, Saint Jude, faithful servant and friend of Jesus, the Church honours and invokes you universally as the patron of hopeless cases and of things almost despaired of.',
      '(Mention your intention.)',
      'Pray for me, that I may receive the consolation and help of heaven in all my necessities, tribulations, and sufferings, and bless God with you for ever. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Saint Jude Thaddeus, pray for us.',
    days: [
      { theme: 'Faithful Apostle', text: 'Saint Jude followed Christ closely even when the road was narrow. Ask for steadfast loyalty to Jesus.' },
      { theme: 'Courage in Hardship', text: 'Bring to God the situation that feels too tangled or heavy for your own strength, trusting that nothing is impossible for him.' },
      { theme: 'Hope Against Despair', text: 'Ask Saint Jude to guard your heart from bitterness and discouragement while you wait for God’s help.' },
      { theme: 'Contending for the Faith', text: 'In his letter, Saint Jude urges believers to build themselves up in faith and pray in the Holy Spirit. Ask for a lively faith.' },
      { theme: 'Mercy Toward the Doubting', text: '“Have mercy on those who waver.” Pray for loved ones who have drifted from prayer or feel distant from the Church.' },
      { theme: 'Endurance in Trial', text: 'Ask for patience in suffering and the quiet wisdom to take the next right step without panic.' },
      { theme: 'Peace in the Home', text: 'Entrust your family’s unspoken worries, health concerns, and financial burdens to God through Saint Jude’s intercession.' },
      { theme: 'Witness of Charity', text: 'Saint Jude carried the Gospel to distant lands. Ask for grace to show practical kindness to someone who feels overlooked today.' },
      { theme: 'Thanksgiving in Hope', text: 'Give thanks to God who is able to keep you from stumbling, trusting his providence in every outcome.' },
    ],
  },
  'rita-of-cascia': {
    title: 'Novena to Saint Rita of Cascia',
    whenPrayed: 'Traditionally prayed May 13–21, or in times of family sorrow and impossible situations.',
    opening: [
      'Saint Rita, patient wife, mother, widow, and religious, you endured deep sorrow without losing your love for Christ. Carry my prayer to the Lord who crowned you with a share in his Passion.',
      '(Mention your intention.)',
      'Obtain for me strength, forgiveness, and peace of heart. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Saint Rita of Cascia, pray for us.',
    days: [
      { theme: 'Patience in a Difficult Home', text: 'For eighteen years Rita answered harshness with gentleness. Pray for peace and tenderness inside every troubled household.' },
      { theme: 'Peacemaker', text: 'Rita prayed ceaselessly to end a bitter family feud. Ask for the grace to forgive and to break cycles of resentment.' },
      { theme: 'Trust in Grief', text: 'After losing both her husband and her sons, Rita clung to God alone. Lift up all widows, parents in grief, and the bereaved.' },
      { theme: 'Perseverance When Doors Close', text: 'Three times Rita was turned away from the convent before God opened the way. Ask for steady perseverance.' },
      { theme: 'Union with Christ Crucified', text: 'Before the crucifix Rita received a thorn wound on her forehead. Unite your hidden crosses to Jesus with love.' },
      { theme: 'Humility in Community', text: 'Rita lived quietly in obedience and care for the sick sisters. Ask for a humble, serving spirit.' },
      { theme: 'Hope in the Impossible', text: 'God granted Rita a blooming rose in winter as a sign of his care. Place your seemingly impossible intention in his hands.' },
      { theme: 'Healing of Old Wounds', text: 'Ask the Lord to heal painful memories and replace fear with quiet trust in his mercy.' },
      { theme: 'Peaceful Surrender', text: 'Entrust your future to God’s faithful love, asking Saint Rita to walk beside you in every season.' },
    ],
  },
  patrick: {
    title: 'Novena to Saint Patrick',
    whenPrayed: 'Traditionally prayed March 8–16, or any nine days.',
    opening: [
      'Saint Patrick, humble apostle and faithful shepherd, you returned in love to the very land where you had been held captive, proclaiming Christ with fearless joy. Intercede for me today.',
      '(Mention your intention.)',
      'May Christ be with me, before me, and behind me in every step. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Saint Patrick, pray for us.',
    days: [
      { theme: 'Finding God in Exile', text: 'Taken captive as a boy, Patrick learned to pray on the hillsides in snow and rain. Ask to meet God even in unwanted seasons.' },
      { theme: 'Listening to God’s Call', text: 'After escaping home, Patrick heard God calling him back to serve the Irish people. Ask for openness to God’s unexpected plans.' },
      { theme: 'Forgiveness of Enemies', text: 'Patrick returned not with bitterness, but with the Gospel for those who had enslaved him. Pray for grace to forgive freely.' },
      { theme: 'Love of the Holy Trinity', text: 'Patrick preached Father, Son, and Holy Spirit clearly and simply. Ask for deeper awe before the Triune God.' },
      { theme: 'Courage Under Pressure', text: 'He faced opposition and danger without abandoning his flock. Ask for moral courage in daily life.' },
      { theme: 'Prayer Without Ceasing', text: 'Patrick prayed scores of times each day and night. Ask for the habit of turning your mind to God throughout ordinary hours.' },
      { theme: 'Care for the Vulnerable', text: 'He spoke boldly against cruelty and slavery. Pray for all who are exploited, displaced, or without a voice.' },
      { theme: 'Passing On the Faith', text: 'Pray for parents, grandparents, teachers, and catechists who hand on the faith to the next generation.' },
      { theme: 'Christ Our Shield', text: 'Ask that Christ may dwell in your heart, your speech, and your home today and always.' },
    ],
  },
  'teresa-of-avila': {
    title: 'Novena to Saint Teresa of Ávila',
    whenPrayed: 'Traditionally prayed October 6–14, or when seeking deeper prayer and interior peace.',
    opening: [
      'Saint Teresa of Jesus, Doctor of Prayer, you taught that prayer is nothing else than a close friendship with the God we know loves us. Present my needs to Christ our Lord.',
      '(Mention your intention.)',
      'Let nothing disturb me, nothing frighten me; God alone suffices. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Saint Teresa of Ávila, pray for us.',
    days: [
      { theme: 'Friendship with God', text: 'Teresa defined mental prayer as speaking often and alone with the One who loves us. Spend a few quiet moments simply with Jesus.' },
      { theme: 'Starting Again', text: 'Teresa struggled for years before giving her whole heart to God. Ask for grace to begin again without discouragement.' },
      { theme: 'The Interior Castle', text: 'God dwells at the centre of the soul. Ask for stillness amid noise so you can remember his presence within.' },
      { theme: 'Humility Is Truth', text: 'Teresa taught that humility means walking in truth—honest about our weakness and confident in God’s mercy.' },
      { theme: 'Determined Perseverance', text: 'She urged friends to keep praying even when prayer feels dry. Ask for faithfulness when feelings fade.' },
      { theme: 'Holiness in Ordinary Tasks', text: '“The Lord walks among the pots and pans.” Offer your household duties and daily work to God with love.' },
      { theme: 'Calm in Anxiety', text: '“Let nothing disturb you, let nothing frighten you.” Release today’s fears into God’s unchanging hands.' },
      { theme: 'Love Proven in Action', text: 'Teresa insisted that true prayer always bears fruit in charity and patience toward others. Practise one quiet act of kindness today.' },
      { theme: 'God Alone Suffices', text: 'Ask for the joyful freedom of trusting that whoever has God lacks nothing.' },
    ],
  },
  'thomas-aquinas': {
    title: 'Novena to Saint Thomas Aquinas',
    whenPrayed: 'Traditionally prayed January 19–27, or before study, exams, and important decisions.',
    opening: [
      'Saint Thomas Aquinas, Angelic Doctor and humble seeker of truth, you united brilliant learning with deep devotion to the Eucharist. Intercede for me before the throne of Wisdom.',
      '(Mention your intention.)',
      'Obtain for me a clear mind, a pure heart, and love for Christ above all things. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Saint Thomas Aquinas, pray for us.',
    days: [
      { theme: 'Love of Truth', text: 'From childhood Thomas asked, “What is God?” Ask for sincere curiosity and honesty in seeking what is true.' },
      { theme: 'Faith and Reason Together', text: 'Thomas showed that faith never fears honest inquiry. Pray for students, scholars, teachers, and all who seek wisdom.' },
      { theme: 'Purity and Self-Mastery', text: 'Thomas guarded his heart fiercely for Christ. Ask for clarity, temperance, and integrity in thought and action.' },
      { theme: 'Humility in Silence', text: 'Mocked as the “Dumb Ox”, Thomas never answered with vanity. Ask for patience and humility when underestimated.' },
      { theme: 'Prayer Before Study', text: 'Thomas knelt before the tabernacle whenever a question baffled him. Bring your own difficult questions to God first.' },
      { theme: 'Devotion to the Eucharist', text: 'Thomas composed hymns of praise for the Blessed Sacrament. Ask for deeper reverence and love for Jesus in the Mass.' },
      { theme: 'Clarity and Charity in Speech', text: 'Thomas always stated his opponents’ arguments fairly and kindly. Ask for patience and respect in every conversation.' },
      { theme: 'Nothing But You, Lord', text: 'When Christ asked what reward Thomas desired, he replied, “Only you, Lord.” Ask to value God above every earthly success.' },
      { theme: 'Wisdom That Serves', text: 'Offer your mind, your work, and your gifts in service of God and the good of others.' },
    ],
  },
  augustine: {
    title: 'Novena to Saint Augustine of Hippo',
    whenPrayed: 'Traditionally prayed August 19–27, or when praying for conversion and renewal of heart.',
    opening: [
      'Saint Augustine, restless seeker who found peace at last in the mercy of God, intercede for me and for all who are searching for truth and healing.',
      '(Mention your intention.)',
      'Our hearts are restless until they rest in you, O Lord. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Saint Augustine, pray for us.',
    days: [
      { theme: 'The Restless Heart', text: 'Augustine chased ambition and pleasure before discovering that only God satisfies the human heart. Bring your deepest longing to Christ.' },
      { theme: 'Honesty Before God', text: 'In his Confessions, Augustine hid nothing from God’s mercy. Ask for the courage to be completely truthful in prayer.' },
      { theme: 'Answered Prayers of Loved Ones', text: 'God heard Saint Monica’s tears for her son in ways she could not foresee. Never lose heart praying for those you love.' },
      { theme: 'Take Up and Read', text: 'A single passage of Scripture pierced Augustine’s hesitation. Ask for ears ready to hear God’s word today.' },
      { theme: 'Beauty Ever Ancient, Ever New', text: '“Late have I loved you.” Thank God for patiently calling you back whenever you have wandered.' },
      { theme: 'Grace That Heals Habits', text: 'Augustine knew how hard it is to break old sins alone. Ask for the strength of Christ’s grace where willpower falls short.' },
      { theme: 'Humble Leadership', text: 'As bishop of Hippo, Augustine served his people tirelessly. Pray for bishops, priests, and parish communities.' },
      { theme: 'Unity in Charity', text: '“In essentials, unity; in non-essentials, liberty; in all things, charity.” Ask for a generous, peacemaking spirit.' },
      { theme: 'Resting in God', text: 'Entrust your mind and heart to the Holy Spirit, asking to love God and neighbour with steady joy.' },
    ],
  },
  monica: {
    title: 'Novena to Saint Monica',
    whenPrayed: 'Traditionally prayed August 18–26, or when praying for children, spouses, and family reconciliation.',
    opening: [
      'Saint Monica, faithful wife and steadfast mother, for years you wept and prayed for your husband and your son Augustine until God transformed their hearts. Intercede for my family and my intention.',
      '(Mention your intention.)',
      'Teach me to pray with patience, gentleness, and unshakeable hope. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Saint Monica, pray for us.',
    days: [
      { theme: 'Faithful Intercession', text: 'Monica never stopped placing her loved ones before God. Name each family member you carry in prayer today.' },
      { theme: 'Gentleness Over Harshness', text: 'Monica won her husband’s respect not through quarrelling, but through patient kindness. Ask for calm speech at home.' },
      { theme: 'Enduring Long Waits', text: 'She prayed for Augustine for more than seventeen years. Ask for hope when answers feel painfully delayed.' },
      { theme: 'Wise Counsel', text: 'A holy bishop told Monica that a child of so many tears could never perish. Trust that God treasures every hidden prayer.' },
      { theme: 'Loving Those Who Drift', text: 'Pray for sons, daughters, and relatives who have stepped away from faith, asking God to surround them with good friends.' },
      { theme: 'Surrendering Control', text: 'When Augustine sailed away against her wishes, God used that very journey to bring him to Saint Ambrose. Trust God’s bigger plan.' },
      { theme: 'Strength in the Eucharist', text: 'Monica attended Mass daily to draw strength for her family. Ask Christ in the Eucharist to sustain your love.' },
      { theme: 'Joy of Reconciliation', text: 'Pray for healing between estranged parents, children, and siblings, that forgiveness may open new doors.' },
      { theme: 'Remembered at the Altar', text: 'Before dying, Monica asked only to be remembered at the altar of the Lord. Entrust your whole family—living and deceased—to God.' },
    ],
  },
  'clare-of-assisi': {
    title: 'Novena to Saint Clare of Assisi',
    whenPrayed: 'Traditionally prayed August 2–10, or when seeking clarity, peace, and Eucharistic faith.',
    opening: [
      'Saint Clare, faithful follower of Christ in poverty and joy, you gazed upon the Lord in the Blessed Sacrament and brought peace to your city. Intercede for me today.',
      '(Mention your intention.)',
      'Lead me to see Christ clearly and love him without reserve. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Saint Clare of Assisi, pray for us.',
    days: [
      { theme: 'Leaving Comfort for Christ', text: 'At eighteen Clare left wealth behind to follow the Gospel wholeheartedly. Ask for freedom from what distracts you from God.' },
      { theme: 'Gazing Upon Jesus', text: 'Clare advised her sisters to gaze upon Christ as a mirror each day. Pause and look upon his goodness with gratitude.' },
      { theme: 'Trust in the Eucharist', text: 'When soldiers threatened her convent, Clare held up the Blessed Sacrament in prayer and her sisters were spared. Trust Jesus truly present.' },
      { theme: 'Joyful Simplicity', text: 'Clare found deep happiness in living simply and sharing everything. Ask for contentment with what you have.' },
      { theme: 'Sisterhood and Community', text: 'She served her sisters with warmth and washed their feet in humility. Pray for unity among friends and family.' },
      { theme: 'Patience in Chronic Illness', text: 'For nearly thirty years Clare suffered poor health without losing peace. Pray for all living with long-term illness.' },
      { theme: 'Steadfast Conviction', text: 'Clare waited decades with quiet courage to protect her community’s way of life. Ask for gentle firmness in what is right.' },
      { theme: 'Light in Darkness', text: 'Her very name means “clear light”. Ask God to bring clarity to any confusion or difficult choice before you.' },
      { theme: 'Thanking God for Creating Us', text: 'Clare’s last words praised God for having created her. Give thanks today for the gift of your life.' },
    ],
  },
  'maximilian-kolbe': {
    title: 'Novena to Saint Maximilian Kolbe',
    whenPrayed: 'Traditionally prayed August 5–13, or when praying for families, courage, and those struggling with addiction.',
    opening: [
      'Saint Maximilian Kolbe, faithful priest and martyr of charity, you gave your life in Auschwitz so that a husband and father might live. Present my prayer to Jesus through the Immaculate Virgin Mary.',
      '(Mention your intention.)',
      'Obtain for me fearless love and fidelity to God’s will. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Saint Maximilian Kolbe, pray for us.',
    days: [
      { theme: 'Choosing Purity and Courage', text: 'As a boy Maximilian embraced both the white crown of purity and the red crown of martyrdom. Ask for a brave and undivided heart.' },
      { theme: 'Entrustment to Mary', text: 'Maximilian trusted the Immaculate Virgin completely as the surest path to Jesus. Place your day into her hands.' },
      { theme: 'Using Every Tool for Good', text: 'He used printing presses and radio to spread truth and hope. Pray that modern media may serve truth, dignity, and peace.' },
      { theme: 'Missionary Zeal', text: 'Despite fragile lungs, Maximilian travelled as far as Japan to share the Gospel. Offer your limitations to God for good.' },
      { theme: 'Freedom from Bondage', text: 'Saint Maximilian is invoked by those struggling with addiction and despair. Pray for healing and freedom for all who feel trapped.' },
      { theme: 'Love Stronger Than Hatred', text: '“Hatred is not a creative force; only love creates.” Ask for grace to answer hostility with dignity and mercy.' },
      { theme: 'Selfless Sacrifice', text: 'He stepped forward quietly to take Franciszek Gajowniczek’s place. Ask for generosity in putting others first today.' },
      { theme: 'Hymns in the Dark', text: 'In the starvation bunker Maximilian led his companions in prayer and song. Pray for all who endure persecution or imprisonment.' },
      { theme: 'Greater Love', text: '“No one has greater love than this, to lay down one’s life for one’s friends.” Ask to live each day in self-giving love.' },
    ],
  },
  'michael-the-archangel': {
    title: 'Novena to Saint Michael the Archangel',
    whenPrayed: 'Traditionally prayed September 20–28, or when seeking spiritual protection and courage.',
    opening: [
      'Saint Michael the Archangel, prince of the heavenly host and defender of God’s people, stand by us in every spiritual struggle and carry our petitions before the throne of the Most High.',
      '(Mention your intention.)',
      'Defend us in battle, and keep our hearts loyal to God alone. Amen.',
    ],
    closing: [
      'Saint Michael the Archangel, defend us in battle. Be our protection against the wickedness and snares of the devil. Amen.',
      DEFAULT_NOVENA_CLOSING,
    ],
    invocation: 'Saint Michael the Archangel, defend us in battle.',
    days: [
      { theme: 'Who Is Like Unto God?', text: 'Michael’s name is a cry of humility and awe before the Creator. Ask to put God first above every idol or fear.' },
      { theme: 'Guard of the Home', text: 'Ask Saint Michael to watch over your household, guarding every family member in coming and going.' },
      { theme: 'Strength Against Temptation', text: 'Pray for alertness and firm resolve whenever subtle compromises or destructive habits tempt you.' },
      { theme: 'Courage for Truth', text: 'Ask for quiet bravery to stand by what is honest and just, even when it is unpopular.' },
      { theme: 'Protection of the Church', text: 'Pray for the Universal Church, for Pope, bishops, priests, and all families striving to live the Gospel.' },
      { theme: 'Peace of Mind', text: 'Ask God to quiet anxious, accusing, or discouraging thoughts and fill your mind with the peace of Christ.' },
      { theme: 'Service of the Angels', text: 'Thank God for the invisible care of the holy angels who praise him and watch over his children.' },
      { theme: 'Defender of the Vulnerable', text: 'Pray for the protection of children, the elderly, first responders, and all who work for justice and safety.' },
      { theme: 'Final Perseverance', text: 'Tradition honours Saint Michael as escort of souls at the hour of death. Ask for the grace of faithful perseverance to the end.' },
    ],
  },
  'our-lady-of-lourdes': {
    title: 'Novena to Our Lady of Lourdes',
    whenPrayed: 'Traditionally prayed February 2–10, or when praying for physical and spiritual healing.',
    opening: [
      'O ever Immaculate Virgin, Mother of Mercy and Health of the Sick, you appeared to Saint Bernadette at Lourdes to call the world to prayer, penance, and trust in your Son. Look kindly upon my need.',
      '(Mention your intention.)',
      'Obtain for us healing of body and soul according to God’s loving will. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Our Lady of Lourdes, pray for us.',
    days: [
      { theme: 'The Immaculate Conception', text: 'At the grotto Mary revealed herself as the Immaculate Conception. Praise God for the grace that filled her from the first moment.' },
      { theme: 'Humility of Bernadette', text: 'Mary chose a poor, asthmatic fourteen-year-old girl as her messenger. Ask for childlike simplicity and honesty.' },
      { theme: 'Health of the Sick', text: 'Bring before Jesus every person carrying illness, pain, or an uncertain diagnosis, asking for comfort and healing.' },
      { theme: 'Living Water', text: 'Bernadette dug in the mud until a clear spring rose. Ask Christ to refresh dry and weary places in your life.' },
      { theme: 'Prayer and Penance', text: 'Our Lady asked for prayer for sinners. Offer one small act of patience or sacrifice today for someone in need of mercy.' },
      { theme: 'The Rosary', text: 'Mary prayed the Rosary alongside Bernadette. Ask for calm attention as you meditate on the life of Jesus with Mary.' },
      { theme: 'Caregivers and Healers', text: 'Pray for doctors, nurses, hospital staff, and family members who serve the sick with quiet compassion.' },
      { theme: 'Peace in Suffering', text: 'Mary told Bernadette she did not promise happiness in this world, but in the next. Ask for hope that outlasts pain.' },
      { theme: 'Magnificat of Gratitude', text: 'Join Mary in magnifying the Lord for his mercy, trusting every medical, spiritual, and family concern to his hands.' },
    ],
  },
  'our-lady-of-fatima': {
    title: 'Novena to Our Lady of Fatima',
    whenPrayed: 'Traditionally prayed May 4–12, or when praying for world peace and conversion of hearts.',
    opening: [
      'Our Lady of Fatima, Mother of Jesus and Mother of the Church, you came to three shepherd children calling us to daily prayer, repentance, and peace. Carry our prayers to your Son.',
      '(Mention your intention.)',
      'Immaculate Heart of Mary, be our refuge and the way that leads us to God. Amen.',
    ],
    closing: [
      'O my Jesus, forgive us our sins, save us from the fires of hell, lead all souls to heaven, especially those most in need of your mercy.',
      DEFAULT_NOVENA_CLOSING,
    ],
    invocation: 'Our Lady of Fatima, pray for us.',
    days: [
      { theme: 'Message of Peace', text: 'Amid a world torn by war, Mary called for prayer and peace. Pray for an end to violence and for peace in every home.' },
      { theme: 'Daily Rosary', text: 'Our Lady asked the children to pray the Rosary every day. Ask for faithfulness to steady, peaceful daily prayer.' },
      { theme: 'Adoration of Jesus', text: 'Before Mary appeared, the Angel taught the children to adore Christ in the Eucharist. Ask for deeper reverence at Mass.' },
      { theme: 'Offering Small Sacrifices', text: 'Saints Francisco and Jacinta offered ordinary discomforts out of love for Jesus and sinners. Offer today’s inconveniences with love.' },
      { theme: 'Mercy for Sinners', text: 'Pray earnestly for those who feel furthest from God’s grace, trusting in the boundless mercy of Christ.' },
      { theme: 'The Immaculate Heart', text: 'Mary promised that her Immaculate Heart would be our refuge. Entrust your worries and loved ones to her maternal care.' },
      { theme: 'Prayer for the Church', text: 'Pray for the Holy Father, bishops, priests, and all Christians enduring hardship for their faith.' },
      { theme: 'Reparation and Gratitude', text: 'Thank God for his patience with humanity, and ask for a heart quick to apologise, forgive, and mend broken ties.' },
      { theme: 'Triumph of Grace', text: 'Renew your trust that God’s mercy has the final word in history and in your own life.' },
    ],
  },
  'our-lady-of-guadalupe': {
    title: 'Novena to Our Lady of Guadalupe',
    whenPrayed: 'Traditionally prayed December 3–11, or whenever seeking maternal reassurance and protection.',
    opening: [
      'Our Lady of Guadalupe, Mother of the true God through whom we live, you spoke words of tender comfort to Saint Juan Diego on Tepeyac Hill. Wrap me and those I love in the folds of your mantle.',
      '(Mention your intention.)',
      'Am I not here, who am your Mother? Hear and intercede for us today. Amen.',
    ],
    closing: [...DEFAULT_CLOSING],
    invocation: 'Our Lady of Guadalupe, pray for us.',
    days: [
      { theme: 'Am I Not Here, Who Am Your Mother?', text: 'Mary met Juan Diego when he was hurrying anxiously to care for his sick uncle. Hear her gentle reassurance in your own worry today.' },
      { theme: 'Dignity of the Humble', text: 'She chose a humble indigenous layman to carry her message to the bishop. Thank God for valuing the lowly and unseen.' },
      { theme: 'Under Her Mantle', text: '“Are you not under my shadow and protection?” Entrust your anxieties, travels, and family safety to her care.' },
      { theme: 'Roses in Winter', text: 'Castilian roses bloomed on a frozen hillside as a sign of God’s tenderness. Ask for eyes to notice small signs of grace.' },
      { theme: 'Healing for the Sick', text: 'Mary restored Juan Diego’s uncle Bernardino to health. Pray for sick relatives and elders in your family.' },
      { theme: 'Reconciliation of Peoples', text: 'Our Lady of Guadalupe united divided peoples around Christ. Pray for harmony across cultures, nations, and neighbourhoods.' },
      { theme: 'Reverence for Life', text: 'Wearing the black sash of an expectant mother, Mary honours every human life. Pray for mothers, unborn children, and families.' },
      { theme: 'The Image on the Tilma', text: 'She left her image on a humble cloak, bowing her head in prayer to the Christ she carries. Ask for humility that points to Jesus.' },
      { theme: 'Joyful Mission', text: 'Go forth today in peace, bringing the gentleness of Mary and the mercy of Jesus to everyone you meet.' },
    ],
  },
};

/**
 * Famous traditional public-domain prayers keyed by canonical saint slug.
 */
export const CURATED_SAINT_PRAYERS: Readonly<Record<string, readonly SeedSaintPrayer[]>> = {
  joseph: SEED_JOSEPH.prayers,
  anthony: SEED_ANTHONY.prayers,
  'padre-pio': [
    ...SEED_PADRE_PIO.prayers,
    {
      slug: 'stay-with-me-lord',
      title: 'Stay With Me, Lord',
      kind: 'Written by Saint Padre Pio · After Communion',
      note: 'Padre Pio’s beloved thanksgiving prayer after receiving the Eucharist.',
      text: [
        'Stay with me, Lord, for it is necessary to have you present so that I do not forget you. You know how easily I abandon you.',
        'Stay with me, Lord, because I am weak and I need your strength, that I may not fall so often. Stay with me, Lord, for you are my life, and without you I am without fervour.',
        'Stay with me, Lord, to show me your will. Stay with me, Lord, so that I hear your voice and follow you. Stay with me, Jesus, for it is getting late and the day is coming to a close, and life passes; death, judgement, eternity approaches.',
        'Stay with me, Jesus, in life with all its dangers; I need you. Let me recognise you as your disciples did at the breaking of the bread, so that the Eucharistic Communion be the light which disperses the darkness, the force which sustains me, the unique joy of my heart. Amen.',
      ],
    },
  ],
  therese: SEED_THERESE.prayers,
  francis: SEED_FRANCIS.prayers,
  patrick: [
    {
      slug: 'breastplate',
      title: 'Saint Patrick’s Breastplate (Excerpt)',
      kind: 'Traditional · Lorica of Saint Patrick',
      note: 'An ancient Irish hymn invoking Christ’s protection around every step.',
      text: [
        'I arise today through a mighty strength, the invocation of the Trinity, through belief in the Threeness, through confession of the Oneness of the Creator of creation.',
        'Christ with me, Christ before me, Christ behind me, Christ in me, Christ beneath me, Christ above me, Christ on my right, Christ on my left, Christ when I lie down, Christ when I sit down, Christ when I arise.',
        'Christ in the heart of every person who thinks of me, Christ in the mouth of everyone who speaks of me, Christ in every eye that sees me, Christ in every ear that hears me. Amen.',
      ],
    },
  ],
  'teresa-of-avila': [
    {
      slug: 'let-nothing-disturb-you',
      title: 'Let Nothing Disturb You',
      kind: 'Written by Saint Teresa of Ávila',
      note: 'Found inside Saint Teresa’s breviary after her death.',
      text: [
        'Let nothing disturb you, let nothing frighten you; all things are passing away: God never changes.',
        'Patience obtains all things. Whoever has God lacks nothing; God alone suffices. Amen.',
      ],
    },
    {
      slug: 'christ-has-no-body',
      title: 'Christ Has No Body Now But Yours',
      kind: 'Traditional · Attributed to Saint Teresa of Ávila',
      note: 'A reflection on serving Christ in daily charity.',
      text: [
        'Christ has no body now on earth but yours; no hands, no feet on earth but yours. Yours are the eyes with which he looks compassion on this world.',
        'Yours are the feet with which he walks to do good; yours are the hands with which he blesses all the world. Amen.',
      ],
    },
  ],
  'thomas-aquinas': [
    {
      slug: 'prayer-before-study',
      title: 'Prayer Before Study',
      kind: 'Written by Saint Thomas Aquinas',
      note: 'Prayed by students, teachers, and anyone beginning thoughtful work.',
      text: [
        'Ineffable Creator, who out of the treasures of your wisdom have appointed three hierarchies of angels and set them in admirable order high above the heavens, and have disposed the diverse portions of the universe in such marvellous array:',
        'You, who are called the true Source of Light and supereminent Principle of Wisdom, be pleased to cast a beam of your radiance upon the darkness of my mind and dispel from me the double darkness of sin and ignorance in which I was born.',
        'Grant me keenness of understanding, capacity for retaining, method and ease in learning, subtlety in interpretation, and abundant grace of expression. Order the beginning, direct the progress, and perfect the achievement of my work, through Christ our Lord. Amen.',
      ],
    },
    {
      slug: 'grant-me-o-lord-my-god',
      title: 'Prayer for a Wise and Steadfast Heart',
      kind: 'Written by Saint Thomas Aquinas',
      note: 'A classic personal prayer of Saint Thomas for virtue in daily life.',
      text: [
        'Grant me, O Lord my God, a mind to know you, a heart to seek you, wisdom to find you, conduct pleasing to you, faithful perseverance in waiting for you, and a hope of finally embracing you. Amen.',
      ],
    },
  ],
  augustine: [
    {
      slug: 'breathe-in-me-holy-spirit',
      title: 'Breathe in Me, O Holy Spirit',
      kind: 'Traditional · Attributed to Saint Augustine',
      note: 'A short daily invocation of the Holy Spirit.',
      text: [
        'Breathe in me, O Holy Spirit, that my thoughts may all be holy. Act in me, O Holy Spirit, that my work, too, may be holy.',
        'Draw my heart, O Holy Spirit, that I love but what is holy. Strengthen me, O Holy Spirit, to defend all that is holy. Guard me, then, O Holy Spirit, that I always may be holy. Amen.',
      ],
    },
    {
      slug: 'late-have-i-loved-you',
      title: 'Late Have I Loved You',
      kind: 'Saint Augustine · Confessions (Book X)',
      note: 'A timeless meditation on discovering God’s abiding presence.',
      text: [
        'Late have I loved you, O Beauty ever ancient, ever new, late have I loved you! You were within me, but I was outside, and it was there that I searched for you.',
        'You called, you shouted, and you broke through my deafness. You flashed, you shone, and you dispelled my blindness. You breathed your fragrance on me; I drew in breath and now I pant for you. I have tasted you, now I hunger and thirst for more. You touched me, and I burned for your peace. Amen.',
      ],
    },
  ],
  'ignatius-of-loyola': [
    {
      slug: 'suscipe',
      title: 'Suscipe (Take, Lord, and Receive)',
      kind: 'Written by Saint Ignatius of Loyola',
      note: 'From the Spiritual Exercises — a prayer of complete self-offering.',
      text: [
        'Take, Lord, and receive all my liberty, my memory, my understanding, and my entire will—all I have and call my own.',
        'You have given all to me. To you, Lord, I return it. Everything is yours; do with it what you will. Give me only your love and your grace; that is enough for me. Amen.',
      ],
    },
    {
      slug: 'prayer-for-generosity',
      title: 'Prayer for Generosity',
      kind: 'Traditional · Attributed to Saint Ignatius of Loyola',
      note: 'A prayer for unselfish service.',
      text: [
        'Lord, teach me to be generous; teach me to serve you as you deserve; to give and not to count the cost, to fight and not to heed the wounds, to toil and not to seek for rest, to labour and not to ask for reward, save that of knowing that I do your will. Amen.',
      ],
    },
  ],
  benedict: [
    {
      slug: 'medal-prayer',
      title: 'Prayer of the Medal of Saint Benedict',
      kind: 'Traditional · Crux Sacra Sit Mihi Lux',
      note: 'The traditional Latin invocation inscribed on the Saint Benedict Medal.',
      text: [
        'May the holy Cross be my light; may the dragon never be my guide. Begone, Satan! Never tempt me with your vanities! What you offer me is evil. Drink the poison yourself.',
        'Peace be with all who dwell in this house, in the name of Christ our Lord. Amen.',
      ],
    },
    {
      slug: 'prayer-for-peace-and-work',
      title: 'Prayer of Saint Benedict',
      kind: 'Traditional · Ora et Labora',
      note: 'For harmony between prayer and daily work.',
      text: [
        'Gracious and holy Father, give us the wisdom to discover you, the intelligence to understand you, the diligence to seek after you, the patience to wait for you, eyes to behold you, a heart to meditate upon you, and a life to proclaim you, through the power of the Spirit of Jesus, our Lord. Amen.',
      ],
    },
  ],
  'jude-thaddeus': [
    {
      slug: 'prayer-in-difficult-times',
      title: 'Prayer to Saint Jude in Difficult Circumstances',
      kind: 'Traditional',
      note: 'A well-known prayer for urgent and seemingly hopeless needs.',
      text: [
        'Most holy Apostle, Saint Jude, faithful servant and friend of Jesus, pray for me, I am so helpless and alone. Intercede with God for me that he bring visible and speedy help where help is almost despaired of.',
        'Come to my assistance in this great need (mention your intention), that I may receive the consolation and help of heaven in all my necessities, tribulations, and sufferings, and that I may praise God with you and all the saints for ever. Amen.',
      ],
    },
  ],
  'clare-of-assisi': [
    {
      slug: 'blessing-of-saint-clare',
      title: 'The Blessing of Saint Clare',
      kind: 'Written by Saint Clare of Assisi',
      note: 'A gentle blessing to pray for family and loved ones.',
      text: [
        'May the Lord bless you and keep you. May he show his face to you and have mercy on you. May he turn his countenance to you and give you peace.',
        'May the Lord be with you always, and wherever you are, may you always be with him. Amen.',
      ],
    },
  ],
  'maximilian-kolbe': [
    {
      slug: 'consecration-to-the-immaculata',
      title: 'Prayer of Entrustment to the Immaculata',
      kind: 'Traditional · After Saint Maximilian Kolbe',
      note: 'A prayer placing one’s life and labours in Mary’s hands to lead souls to Christ.',
      text: [
        'O Immaculata, Queen of heaven and earth, refuge of sinners and our most loving Mother, God has willed to entrust the entire order of mercy to you.',
        'I cast myself at your feet, humbly begging you to take me with all that I am and have, wholly to yourself as your possession and property. Use me, Mother, to bring the light of your Son’s love to all whom I meet today. Amen.',
      ],
    },
  ],
};

/**
 * Merges base prayers (e.g. bundled seed prayers or an imported closing prayer) with
 * curated traditional saint prayers, deduplicating by normalized slug while preserving order.
 */
export function mergeCuratedSaintPrayers(
  basePrayers: readonly SeedSaintPrayer[],
  curatedPrayers?: readonly SeedSaintPrayer[],
): SeedSaintPrayer[] {
  const combined: SeedSaintPrayer[] = [];
  const seenSlugs = new Set<string>();

  for (const prayer of [...basePrayers, ...(curatedPrayers ?? [])]) {
    const normalizedSlug = prayer.slug.trim().toLowerCase();
    if (normalizedSlug && seenSlugs.has(normalizedSlug)) {
      continue;
    }
    if (normalizedSlug) {
      seenSlugs.add(normalizedSlug);
    }
    combined.push({
      ...prayer,
      text: [...prayer.text],
    });
  }

  return deduplicatePrayerSlugs(combined);
}
