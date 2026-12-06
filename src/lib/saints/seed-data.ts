import type { NovenaDayEntry } from '@/lib/supabase/database.types';

export interface SeedSaintPrayer {
  slug: string;
  title: string;
  kind: string;
  note: string | null;
  text: string[];
}

export interface SeedSaintNovena {
  title: string;
  whenPrayed: string;
  opening: string[];
  closing: string[];
  invocation: string;
  days: NovenaDayEntry[];
}

export interface SeedSaint {
  slug: string;
  name: string;
  subtitle: string;
  feastMonth: number;
  feastDay: number;
  rank: string;
  lived: string;
  patronOf: string[];
  honours: string;
  teaser: string;
  background: string;
  life: string[];
  messageQuote: string;
  messageSource: string;
  messageText: string;
  assetFile: string;
  portraitPath: string;
  portraitAlt: string;
  portraitCredit: string;
  portraitPosX: number;
  portraitPosY: number;
  tintPrimary: string;
  tintSecondary: string;
  sourceUrl: string;
  prayers: SeedSaintPrayer[];
  novena: SeedSaintNovena;
}

export interface SeedDailyPrayer {
  slug: string;
  title: string;
  category: 'morning' | 'evening' | 'devotion' | 'common';
  kind: string;
  note: string | null;
  text: string[];
  sortOrder: number;
}

export const SEED_SAINTS: readonly SeedSaint[] = [
  {
    slug: 'joseph',
    name: 'Saint Joseph',
    subtitle: 'Husband of the Blessed Virgin Mary',
    feastMonth: 3,
    feastDay: 19,
    rank: 'Solemnity',
    lived: 'First century',
    patronOf: ['The Universal Church', 'Fathers', 'Carpenters and workers', 'A happy death'],
    honours: 'Patron of the Universal Church',
    teaser: 'The quiet carpenter of Nazareth whom God trusted to guard Jesus and Mary.',
    background:
      'Joseph was a carpenter of Nazareth, descended from the house of King David. God chose him to be the husband of Mary and the earthly father of Jesus. Everything we know about him for certain comes from the Gospels, where he never speaks a single word — he simply listens and acts.',
    life: [
      'When Joseph learned that Mary was with child, an angel told him in a dream not to be afraid to take her as his wife. He woke and did exactly as he was asked. It was Joseph who gave the child the name Jesus, taking on the full responsibility of a father.',
      'Three more times an angel guided him in dreams: to flee with his family to Egypt, to return when the danger had passed, and to settle in Nazareth. Each time Joseph got up and went, without delay and without complaint.',
      'In Nazareth he worked with his hands, provided for his family and taught Jesus his trade. The Gospel tells us that Jesus was obedient to Mary and Joseph. Because he protected the Holy Family, the Church honours him as her own protector and Patron of the Universal Church.',
    ],
    messageQuote: 'And Joseph rising up from sleep, did as the angel of the Lord had commanded him.',
    messageSource: 'Matthew 1:24',
    messageText:
      'Joseph shows that holiness does not need many words. Faithful listening, prompt obedience and quiet, steady care for the people God gives us are enough to make a saint.',
    assetFile: 'joseph.jpg',
    portraitPath: '00000000-0000-4000-8000-000000000001.jpg',
    portraitAlt: 'Painting of Saint Joseph holding the infant Jesus',
    portraitCredit: 'Guido Reni, “St Joseph with the Infant Jesus” — public domain, via Wikimedia Commons',
    portraitPosX: 50,
    portraitPosY: 22,
    tintPrimary: '#4d371a',
    tintSecondary: '#271b0c',
    sourceUrl: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/march-19-saint-joseph-husband-of-the-blessed-virgin-mary/',
    prayers: [
      {
        slug: 'memorare',
        title: 'Memorare to Saint Joseph',
        kind: 'Traditional',
        note: 'A prayer of confidence in Saint Joseph’s protection.',
        text: [
          'Remember, O most chaste spouse of the Virgin Mary, that never was it known that anyone who implored your help and sought your intercession was left unassisted.',
          'Full of confidence in your power, I fly unto you and beg your protection. Despise not, O Guardian of the Redeemer, my humble supplication, but in your bounty hear and answer me. Amen.',
        ],
      },
      {
        slug: 'to-you-o-blessed-joseph',
        title: 'To You, O Blessed Joseph',
        kind: 'Traditional · Pope Leo XIII',
        note: 'Often prayed after the Rosary, especially in October.',
        text: [
          'To you, O blessed Joseph, do we come in our tribulation, and having implored the help of your most holy Spouse, we confidently invoke your patronage also.',
          'Through that charity which bound you to the Immaculate Virgin Mother of God, and through the paternal love with which you embraced the Child Jesus, we humbly beg you graciously to regard the inheritance which Jesus Christ has purchased by his Blood, and with your power and strength to aid us in our necessities.',
          'O most watchful guardian of the Holy Family, defend the chosen children of Jesus Christ. O most loving father, ward off from us every contagion of error and corrupting influence. O our most mighty protector, be kind to us and from heaven assist us in our struggle with the power of darkness.',
          'As once you rescued the Child Jesus from deadly peril, so now protect God’s Holy Church from the snares of the enemy and from all adversity. Shield, too, each one of us by your constant protection, so that, supported by your example and your aid, we may be able to live piously, to die in holiness, and to obtain eternal happiness in heaven. Amen.',
        ],
      },
    ],
    novena: {
      title: 'Novena to Saint Joseph',
      whenPrayed: 'Traditionally prayed March 10–18, or any nine days.',
      opening: [
        'Saint Joseph, guardian of the Redeemer and spouse of the Virgin Mary, I come to you with trust. Present my prayer to Jesus, who obeyed you on earth.',
        '(Mention your intention.)',
        'Teach me to do the Father’s will as you did. Amen.',
      ],
      closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
      invocation: 'Saint Joseph, pray for us.',
      days: [
        { theme: 'Chosen by God', text: 'God entrusted his Son to a carpenter from Nazareth. Ask for the grace to accept the mission God gives you, however hidden it may be.' },
        { theme: 'A just man', text: 'Scripture calls Joseph “just”. Ask for an upright heart that treats everyone with fairness and mercy.' },
        { theme: 'Listening in silence', text: 'Not one word of Joseph is recorded; he listened. Ask for the quiet you need to hear God.' },
        { theme: 'Prompt obedience', text: 'When the angel spoke, Joseph rose and acted. Ask for the courage to do what is right without delay.' },
        { theme: 'Husband of Mary', text: 'Joseph loved Mary with a faithful and selfless love. Pray for married couples and for all who are preparing for marriage.' },
        { theme: 'Father and guardian', text: 'He named Jesus, protected him and taught him his trade. Pray for fathers and for everyone who cares for children.' },
        { theme: 'The worker', text: 'In the workshop at Nazareth ordinary work became holy. Offer your own work today, and pray for those who are looking for employment.' },
        { theme: 'Protector in danger', text: 'Joseph led his family to safety in Egypt. Pray for migrants, refugees and families in difficulty.' },
        { theme: 'Patron of a happy death', text: 'Tradition holds that Joseph died in the company of Jesus and Mary. Entrust to him the hour of your own death and all who will die today.' },
      ],
    },
  },
  {
    slug: 'anthony',
    name: 'Saint Anthony of Padua',
    subtitle: 'Priest and Doctor of the Church',
    feastMonth: 6,
    feastDay: 13,
    rank: 'Memorial',
    lived: '1195–1231',
    patronOf: ['Lost articles', 'The poor and the hungry', 'Travellers', 'Expectant mothers', 'Fishermen'],
    honours: 'Canonised 1232 · Doctor of the Church 1946',
    teaser: 'The Franciscan preacher whose words and deeds drew thousands back to God.',
    background:
      'Anthony was born Fernando Martins de Bulhões in Lisbon, Portugal, to a noble family. He became an Augustinian canon at fifteen, was ordained a priest, and then joined the newly founded Franciscans. He became one of the greatest preachers the Church has known and died near Padua, Italy, aged only thirty-five.',
    life: [
      'While studying in Coimbra, Fernando met a small group of Franciscan friars and was struck by their poverty and joy. When the bodies of five Franciscans martyred in Morocco were carried through the city, he asked to join the order, taking the name Anthony.',
      'He set out for Morocco himself, but fell seriously ill. On the voyage home a storm drove his ship to Sicily. He made his way to Assisi and was sent to a quiet hermitage near Forlì, where no one suspected his learning.',
      'One day he was asked to preach at short notice. His hearers were astonished at his knowledge of Scripture and his holiness. From then on he preached across Italy and France, and Saint Francis entrusted him with teaching theology to the friars. Pope Gregory IX, who called him the “Ark of the Testament”, canonised him less than a year after his death.',
    ],
    messageQuote: 'Actions speak louder than words; let your words teach and your actions speak.',
    messageSource: 'From a sermon of Saint Anthony',
    messageText:
      'Anthony reminds us that faith is proved by how we live. The Gospel is preached most convincingly through humility, patience and practical love of the poor.',
    assetFile: 'anthony.jpg',
    portraitPath: '00000000-0000-4000-8000-000000000002.jpg',
    portraitAlt: 'Painting of Saint Anthony of Padua in a Franciscan habit',
    portraitCredit: 'Francisco de Zurbarán, “Santo Antônio de Pádua” — public domain, via Wikimedia Commons',
    portraitPosX: 50,
    portraitPosY: 12,
    tintPrimary: '#4a3d2f',
    tintSecondary: '#241e17',
    sourceUrl: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/june-13--st-antony-of-padua',
    prayers: [
      {
        slug: 'unfailing-prayer',
        title: 'Unfailing Prayer to Saint Anthony',
        kind: 'Traditional',
        note: 'A well-loved prayer for any need.',
        text: [
          'O holy Saint Anthony, gentlest of saints, your love for God and charity for his creatures made you worthy, when on earth, to possess miraculous powers. Encouraged by this thought, I implore you to obtain for me (mention your request).',
          'O gentle and loving Saint Anthony, whose heart was ever full of human sympathy, whisper my petition into the ears of the sweet Infant Jesus, who loved to be folded in your arms; and the gratitude of my heart will ever be yours. Amen.',
        ],
      },
      {
        slug: 'lost-things',
        title: 'Prayer to Find What Is Lost',
        kind: 'Prayer',
        note: 'For lost belongings — and for lost peace, faith or friendship.',
        text: [
          'Saint Anthony, faithful friend of all who call on you, I come to you with confidence. Help me to find (mention what is lost), if it is God’s will.',
          'Above all, help me never to lose what matters most: my faith in Jesus, my hope in his promises and my love for those around me. Amen.',
        ],
      },
    ],
    novena: {
      title: 'Novena to Saint Anthony',
      whenPrayed: 'Traditionally prayed June 4–12, or on nine Tuesdays.',
      opening: [
        'Saint Anthony, servant of the Gospel and friend of the poor, you never turned away anyone who asked for your help. Carry my prayer to the Child Jesus whom you held in your arms.',
        '(Mention your intention.)',
        'Obtain for me what I ask, if it is for my good, and a heart that seeks God above all things. Amen.',
      ],
      closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
      invocation: 'Saint Anthony, pray for us.',
      days: [
        { theme: 'Seeking God first', text: 'As a young man Fernando left a comfortable life to belong wholly to God. Ask for the grace to put God first.' },
        { theme: 'Moved by the martyrs', text: 'The witness of five Franciscan martyrs changed his path. Ask for the courage to live your faith openly.' },
        { theme: 'When plans change', text: 'Illness and a storm overturned Anthony’s plans, and God used both. Ask to trust God when your own plans fail.' },
        { theme: 'Hidden and humble', text: 'At first he served unnoticed in a hermitage. Ask for the humility to serve without recognition.' },
        { theme: 'Lover of Scripture', text: 'He knew the Scriptures so well that the Pope called him the “Ark of the Testament”. Ask for a love of God’s word.' },
        { theme: 'Words and deeds', text: '“Let your words teach and your actions speak.” Ask that your life may match what you profess.' },
        { theme: 'Friend of the poor', text: 'Anthony spoke up for the poor and for those in debt. Pray for people in need, and for a generous heart.' },
        { theme: 'Finder of what is lost', text: 'Ask Saint Anthony to help you recover what you have lost — a belonging, your peace, your faith or a friendship.' },
        { theme: 'Close to the Child Jesus', text: 'He is pictured holding the Christ Child. Ask for a simple, close friendship with Jesus.' },
      ],
    },
  },
  {
    slug: 'padre-pio',
    name: 'Saint Padre Pio',
    subtitle: 'Saint Pio of Pietrelcina, Priest',
    feastMonth: 9,
    feastDay: 23,
    rank: 'Memorial',
    lived: '1887–1968',
    patronOf: ['Adolescents', 'Civil defence volunteers', 'Those under stress', 'Spiritual healing'],
    honours: 'Canonised 2002 by Pope John Paul II',
    teaser: 'The Capuchin friar who bore the wounds of Christ and spent his life in the confessional.',
    background:
      'Padre Pio was born Francesco Forgione in Pietrelcina, a farming town in southern Italy. He entered the Capuchin Franciscans at fifteen and was ordained a priest in 1910. For more than fifty years he lived at the friary of San Giovanni Rotondo, where people from all over the world came to him for confession and counsel.',
    life: [
      'Francesco grew up in a poor and devout family. At ten he met a travelling Capuchin friar and decided to become one himself. His father went to work in America to pay for the schooling he needed.',
      'On September 20, 1918, while praying after Mass, he received the stigmata — the wounds of Christ in his hands, feet and side — which he carried for fifty years. Crowds came to San Giovanni Rotondo. He heard confessions for many hours a day, and many reported healings and conversions through his prayers.',
      'For a time Church authorities restricted his ministry while his case was examined, and he obeyed without complaint. He founded a hospital, the Home for the Relief of Suffering, which opened in 1956. He died on September 23, 1968, and was canonised by Pope John Paul II on June 16, 2002.',
    ],
    messageQuote: 'Pray, hope, and don’t worry.',
    messageSource: 'Saint Padre Pio',
    messageText:
      'Padre Pio called prayer the best weapon we have and the key that opens the heart of God. His counsel is simple: pray faithfully, trust God completely, and leave your worries in his hands.',
    assetFile: 'padre-pio.jpg',
    portraitPath: '00000000-0000-4000-8000-000000000003.jpg',
    portraitAlt: 'Photograph of Saint Padre Pio',
    portraitCredit: 'Portrait photograph of Padre Pio — public domain, via Wikimedia Commons',
    portraitPosX: 50,
    portraitPosY: 20,
    tintPrimary: '#463529',
    tintSecondary: '#201711',
    sourceUrl: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/september-23---st-pio-of-pietrelcina-padre-pio-priest',
    prayers: [
      {
        slug: 'sacred-heart',
        title: 'Prayer to the Sacred Heart of Jesus',
        kind: 'Traditional · St Margaret Mary Alacoque',
        note: 'Padre Pio prayed this every day for all who asked for his prayers.',
        text: [
          'O my Jesus, you have said: “Truly I say to you, ask and you will receive, seek and you will find, knock and it will be opened to you.” Behold, I knock, I seek and ask for the grace of (mention your request).',
          'Our Father… Hail Mary… Glory Be… Sacred Heart of Jesus, I place all my trust in you.',
          'O my Jesus, you have said: “Truly I say to you, if you ask anything of the Father in my name, he will give it to you.” Behold, in your name, I ask the Father for the grace of (mention your request).',
          'Our Father… Hail Mary… Glory Be… Sacred Heart of Jesus, I place all my trust in you.',
          'O my Jesus, you have said: “Truly I say to you, heaven and earth will pass away but my words will not pass away.” Encouraged by your infallible words, I now ask for the grace of (mention your request).',
          'Our Father… Hail Mary… Glory Be… Sacred Heart of Jesus, I place all my trust in you.',
          'O Sacred Heart of Jesus, for whom it is impossible not to have compassion on the afflicted, have pity on us sinners and grant us the grace which we ask of you, through the Sorrowful and Immaculate Heart of Mary, your tender Mother and ours.',
          '(Pray the Hail, Holy Queen and add: Saint Joseph, foster father of Jesus, pray for us.)',
        ],
      },
      {
        slug: 'intercession',
        title: 'Prayer for Padre Pio’s Intercession',
        kind: 'Prayer',
        note: 'For times of worry, illness or discouragement.',
        text: [
          'Saint Pio, you carried the wounds of Christ and the burdens of all who came to you. Pray for me in my need (mention your intention).',
          'Teach me to pray, to hope and not to worry; to trust in God’s mercy in the confessional and to find strength in the Eucharist. Amen.',
        ],
      },
    ],
    novena: {
      title: 'Novena with Saint Padre Pio',
      whenPrayed: 'Traditionally prayed September 14–22, or any nine days.',
      opening: [
        'Saint Pio of Pietrelcina, faithful confessor and friend of all who suffer, you prayed each day for those who asked your help. Pray with me and for me to the Sacred Heart of Jesus.',
        '(Mention your intention.)',
        'Sacred Heart of Jesus, I place all my trust in you. Amen.',
      ],
      closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
      invocation: 'Saint Pio, pray for us.',
      days: [
        { theme: 'Prayer', text: 'Padre Pio called prayer the key that opens the heart of God. Ask for faithfulness to daily prayer.' },
        { theme: 'Hope', text: '“Pray, hope, and don’t worry.” Hand over to God the one worry that weighs on you most today.' },
        { theme: 'Humility', text: 'He taught that God speaks to the humble. Ask for a humble heart before God and before others.' },
        { theme: 'The Eucharist', text: 'The Mass was the centre of his day. Ask for a deeper love of Jesus in the Eucharist.' },
        { theme: 'Mercy in confession', text: 'He spent long hours hearing confessions. Ask for the grace of a sincere confession and a fresh start.' },
        { theme: 'Suffering with Christ', text: 'He bore the wounds of Christ for fifty years. Unite your own suffering to the Cross of Jesus.' },
        { theme: 'Patience when misunderstood', text: 'When his ministry was restricted, he obeyed without complaint. Ask for patience and peace when you are misjudged.' },
        { theme: 'Care for the sick', text: 'He built a hospital for the relief of suffering. Pray for the sick and for those who care for them.' },
        { theme: 'Heaven, our home', text: 'He spoke of heaven as our true homeland. Ask for the grace to persevere in faith to the end.' },
      ],
    },
  },
  {
    slug: 'therese',
    name: 'Saint Thérèse of Lisieux',
    subtitle: 'The Little Flower · Virgin and Doctor of the Church',
    feastMonth: 10,
    feastDay: 1,
    rank: 'Memorial',
    lived: '1873–1897',
    patronOf: ['Missions and missionaries', 'Florists', 'The sick', 'Those who have lost parents'],
    honours: 'Canonised 1925 · Doctor of the Church 1997',
    teaser: 'The young Carmelite who taught the world her “Little Way” of trust and love.',
    background:
      'Thérèse Martin was born in Alençon, France, the youngest of five surviving sisters in a deeply loving family. She entered the Carmelite convent in Lisieux at just fifteen and lived a hidden life of prayer until her death from tuberculosis at twenty-four. Her autobiography, Story of a Soul, made her one of the best-loved saints of modern times.',
    life: [
      'Thérèse lost her mother, Zélie, when she was four. She grew up very close to her father, Louis, and to her sisters, and later said that she first learned the love of God through the love of her family. Her parents are now canonised saints themselves.',
      'Just before her fifteenth birthday she won permission to enter Carmel, and joined the community on April 9, 1888. There she lived an ordinary convent life — prayer, work, and the daily effort of being kind to the sisters around her.',
      'She understood that she could not do great things, so she chose to do small things with great love and to trust God as a child trusts a father. She called this her “Little Way”. In her last eighteen months she suffered both illness and a deep trial of faith. She died on September 30, 1897, was canonised in 1925 and was declared a Doctor of the Church in 1997.',
    ],
    messageQuote: 'I will spend my heaven doing good on earth.',
    messageSource: 'Saint Thérèse of Lisieux',
    messageText:
      'Thérèse teaches that holiness is within everyone’s reach. A smile, a kind word or a hidden sacrifice, offered with love and complete trust in God’s mercy, is the Little Way to heaven.',
    assetFile: 'therese.jpg',
    portraitPath: '00000000-0000-4000-8000-000000000004.jpg',
    portraitAlt: 'Photograph of Saint Thérèse of Lisieux in her Carmelite habit',
    portraitCredit: 'Photograph of Saint Thérèse of Lisieux — public domain, via Wikimedia Commons',
    portraitPosX: 50,
    portraitPosY: 18,
    tintPrimary: '#56323a',
    tintSecondary: '#2a181c',
    sourceUrl: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/october-1---st-therese-of-lisieux-religious-and-doctor-of-the-church',
    prayers: [
      {
        slug: 'rose-prayer',
        title: 'Rose Prayer to Saint Thérèse',
        kind: 'Traditional',
        note: 'Also used as the daily prayer of her novena.',
        text: [
          'O Little Thérèse of the Child Jesus, please pick for me a rose from the heavenly gardens and send it to me as a message of love.',
          'O Little Flower of Jesus, ask God today to grant the favours I now place with confidence in your hands (mention your requests).',
          'Saint Thérèse, help me to always believe, as you did, in God’s great love for me, so that I might imitate your “Little Way” each day. Amen.',
        ],
      },
      {
        slug: 'morning-offering',
        title: 'Morning Offering of Saint Thérèse',
        kind: 'Written by Saint Thérèse',
        note: 'A prayer to begin the day.',
        text: [
          'O my God! I offer you all my actions of this day for the intentions and for the glory of the Sacred Heart of Jesus. I desire to sanctify every beat of my heart, my every thought, my simplest works, by uniting them to its infinite merits; and I wish to make reparation for my sins by casting them into the furnace of its merciful love.',
          'O my God! I ask of you for myself and for those whom I hold dear, the grace to fulfil perfectly your holy will, to accept for love of you the joys and sorrows of this passing life, so that we may one day be united together in heaven for all eternity. Amen.',
        ],
      },
    ],
    novena: {
      title: 'Novena to Saint Thérèse',
      whenPrayed: 'Traditionally prayed September 22–30, or any nine days.',
      opening: [
        'O Little Thérèse of the Child Jesus, please pick for me a rose from the heavenly gardens and send it to me as a message of love. Ask God today to grant the favour I now place with confidence in your hands.',
        '(Mention your intention.)',
        'Help me to believe, as you did, in God’s great love for me. Amen.',
      ],
      closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
      invocation: 'Saint Thérèse of the Child Jesus, pray for us.',
      days: [
        { theme: 'Loved by the Father', text: 'Thérèse first learned God’s love at home. Ask for the grace to believe that God loves you just as you are.' },
        { theme: 'Littleness', text: 'She saw herself as a little flower, content to be small. Ask for freedom from the need to be important.' },
        { theme: 'Trust', text: 'The Little Way is confidence in God’s mercy, like a child in a father’s arms. Place your biggest fear in his hands.' },
        { theme: 'Small things, great love', text: 'She offered hidden acts of love: a smile, a kind word. Do one small thing with great love today.' },
        { theme: 'Patience with others', text: 'In the convent she chose kindness toward the sisters she found most difficult. Pray for someone who tries your patience.' },
        { theme: 'Faith in the dark', text: 'In her last months she endured a trial of faith and kept believing. Pray for all who struggle with doubt.' },
        { theme: 'Suffering with love', text: 'She bore her illness without bitterness. Pray for the sick, especially those with no one to care for them.' },
        { theme: 'A heart for the missions', text: 'She never left Carmel, yet she prayed constantly for missionaries. Pray for missionaries and priests.' },
        { theme: 'A shower of roses', text: 'She promised to spend her heaven doing good on earth. Ask for her intercession with complete confidence.' },
      ],
    },
  },
  {
    slug: 'francis',
    name: 'Saint Francis of Assisi',
    subtitle: 'Founder of the Franciscan Order',
    feastMonth: 10,
    feastDay: 4,
    rank: 'Memorial',
    lived: 'c. 1182–1226',
    patronOf: ['Animals', 'Ecology', 'Peace', 'Families', 'Merchants'],
    honours: 'Canonised 1228 by Pope Gregory IX',
    teaser: 'The merchant’s son who gave up everything to follow Christ in poverty and joy.',
    background:
      'Francis was born in Assisi, Italy, the son of a wealthy cloth merchant. A lively and popular young man, he dreamed of becoming a knight. War, imprisonment and illness changed him, and he gave up his inheritance to live the Gospel in complete poverty. The brotherhood that gathered around him became the Franciscan Order.',
    life: [
      'As a young soldier Francis was captured in battle and spent a year in prison, followed by months of illness. Setting out for war a second time, he had a vision that sent him home to Assisi to look for God’s will instead.',
      'Praying in the ruined church of San Damiano, he heard Christ say from the crucifix: “Go, repair my house, which is falling into ruin.” He began rebuilding churches with his own hands, cared for lepers, and before the Bishop of Assisi renounced his father’s wealth, choosing God alone as his Father.',
      'Others joined him, and the Pope approved their way of life in 1209. Francis preached peace, praised God through all creation and set up the first Christmas crib at Greccio. Two years before his death he received the stigmata on Mount La Verna. He died on the evening of October 3, 1226, and was canonised less than two years later.',
    ],
    messageQuote: 'Praised be you, my Lord, with all your creatures.',
    messageSource: 'Canticle of the Creatures',
    messageText:
      'Francis shows that the less we cling to, the freer we are to love. He invites us to live simply, to be peacemakers and to see every person and every creature as a gift from God.',
    assetFile: 'francis.jpg',
    portraitPath: '00000000-0000-4000-8000-000000000005.jpg',
    portraitAlt: 'Medieval fresco portrait of Saint Francis of Assisi',
    portraitCredit: 'Cimabue, detail of a fresco in the Basilica of Saint Francis, Assisi — public domain, via Wikimedia Commons',
    portraitPosX: 50,
    portraitPosY: 15,
    tintPrimary: '#4b3c26',
    tintSecondary: '#231b10',
    sourceUrl: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/october-4--st-francis-of-assisi',
    prayers: [
      {
        slug: 'peace-prayer',
        title: 'Peace Prayer',
        kind: 'Traditional · attributed to Saint Francis',
        note: 'Long associated with Saint Francis and his spirit of peace.',
        text: [
          'Lord, make me an instrument of your peace: where there is hatred, let me sow love; where there is injury, pardon; where there is doubt, faith; where there is despair, hope; where there is darkness, light; where there is sadness, joy.',
          'O divine Master, grant that I may not so much seek to be consoled as to console, to be understood as to understand, to be loved as to love.',
          'For it is in giving that we receive, it is in pardoning that we are pardoned, and it is in dying that we are born to eternal life. Amen.',
        ],
      },
      {
        slug: 'san-damiano',
        title: 'Prayer Before the Crucifix',
        kind: 'Written by Saint Francis',
        note: 'Prayed by Francis at San Damiano as he searched for God’s will.',
        text: [
          'Most High, glorious God, enlighten the darkness of my heart and give me true faith, certain hope and perfect charity, sense and knowledge, Lord, that I may carry out your holy and true command. Amen.',
        ],
      },
      {
        slug: 'canticle',
        title: 'Canticle of the Creatures (excerpt)',
        kind: 'Written by Saint Francis',
        note: 'His hymn of praise, composed near the end of his life.',
        text: [
          'Most High, all-powerful, good Lord, yours are the praises, the glory, the honour and all blessing.',
          'Praised be you, my Lord, with all your creatures, especially Sir Brother Sun, who is the day, and through whom you give us light.',
          'Praised be you, my Lord, through Sister Moon and the stars; in heaven you formed them clear and precious and beautiful.',
          'Praised be you, my Lord, through those who give pardon for your love and bear infirmity and tribulation.',
          'Praise and bless my Lord, and give him thanks, and serve him with great humility.',
        ],
      },
    ],
    novena: {
      title: 'Novena to Saint Francis',
      whenPrayed: 'Traditionally prayed September 25 – October 3, or any nine days.',
      opening: [
        'Saint Francis, poor and humble follower of Christ, you found perfect joy in belonging to God alone. Pray for me, that I may hear the Lord’s voice as you did.',
        '(Mention your intention.)',
        'Help me to be an instrument of his peace. Amen.',
      ],
      closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
      invocation: 'Saint Francis, pray for us.',
      days: [
        { theme: 'Conversion', text: 'Failure and illness led Francis to ask what God wanted of him. Ask for the grace of a changed heart.' },
        { theme: 'Listening', text: 'Before the crucifix at San Damiano he heard, “Go, repair my house.” Ask what God is asking of you.' },
        { theme: 'Poverty', text: 'He gave up his inheritance to rely on God alone. Ask for freedom from attachment to possessions.' },
        { theme: 'The outcast', text: 'He embraced the lepers he had once feared. Ask to see Christ in the people you tend to avoid.' },
        { theme: 'Brothers and sisters', text: 'He called everyone brother and sister. Pray for your family and your community.' },
        { theme: 'Creation', text: 'He praised God through Brother Sun and Sister Moon. Give thanks for creation and ask to care for it well.' },
        { theme: 'Peace', text: 'He crossed the battle lines of a crusade to meet the Sultan in peace. Pray for peace, and be a peacemaker today.' },
        { theme: 'The Cross', text: 'On Mount La Verna he received the wounds of Christ. Ask for a deeper love of Jesus crucified.' },
        { theme: 'Sister Death', text: 'He welcomed death singing God’s praise. Ask for a joyful trust in eternal life.' },
      ],
    },
  },
];

export const SEED_DAILY_PRAYERS: readonly SeedDailyPrayer[] = [
  {
    slug: 'morning-offering',
    title: 'Traditional Morning Offering',
    category: 'morning',
    kind: 'Traditional',
    note: 'A calm prayer to offer the day to God upon waking.',
    sortOrder: 1,
    text: [
      'O Jesus, through the Immaculate Heart of Mary, I offer you my prayers, works, joys, and sufferings of this day for all the intentions of your Sacred Heart, in union with the Holy Sacrifice of the Mass throughout the world, in reparation for my sins, for the intentions of all my relatives and friends, and in particular for the intentions of the Holy Father. Amen.',
    ],
  },
  {
    slug: 'guardian-angel',
    title: 'Prayer to One’s Guardian Angel',
    category: 'morning',
    kind: 'Traditional',
    note: 'Prayed morning and night for protection and guidance.',
    sortOrder: 2,
    text: [
      'Angel of God, my guardian dear, to whom God’s love commits me here, ever this day be at my side, to light and guard, to rule and guide. Amen.',
    ],
  },
  {
    slug: 'morning-consecration-to-mary',
    title: 'Morning Consecration to Mary',
    category: 'morning',
    kind: 'Traditional Marian Prayer',
    note: 'A short daily entrustment to the Blessed Virgin Mary.',
    sortOrder: 3,
    text: [
      'My Queen and my Mother, I give myself entirely to you, and to show my devotion to you, I consecrate to you this day my eyes, my ears, my mouth, my heart, my whole being without reserve.',
      'Wherefore, good Mother, as I am your own, keep me, guard me, as your property and possession. Amen.',
    ],
  },
  {
    slug: 'grace-before-meals',
    title: 'Grace Before Meals',
    category: 'morning',
    kind: 'Traditional · Daily Table Prayer',
    note: 'Prayed before eating to give thanks for daily bread.',
    sortOrder: 4,
    text: [
      '(Make the Sign of the Cross.)',
      'Bless us, O Lord, and these thy gifts, which we are about to receive from thy bounty, through Christ our Lord. Amen.',
    ],
  },
  {
    slug: 'act-of-contrition',
    title: 'Act of Contrition',
    category: 'evening',
    kind: 'Traditional',
    note: 'A prayer of repentance at the close of the day or before Confession.',
    sortOrder: 1,
    text: [
      'O my God, I am heartily sorry for having offended thee, and I detest all my sins because of thy just punishments, but most of all because they offend thee, my God, who art all good and deserving of all my love.',
      'I firmly resolve, with the help of thy grace, to sin no more and to avoid the near occasions of sin. Amen.',
    ],
  },
  {
    slug: 'evening-examen',
    title: 'Evening Examen & Night Prayer',
    category: 'evening',
    kind: 'Traditional · Night Prayer',
    note: 'A quiet way to place the day and those you love into God’s hands.',
    sortOrder: 2,
    text: [
      '(Pause in silence to thank God for the gifts of today, and recall where you needed his mercy.)',
      'Lord, thank you for bringing me safely to the close of this day. Forgive whatever I have left undone or done without love, and heal what I cannot mend.',
      'Watch over my family, relatives and friends through the night, and grant us peaceful rest in your care. Into your hands, Lord, I commend my spirit. Amen.',
    ],
  },
  {
    slug: 'grace-after-meals',
    title: 'Grace After Meals',
    category: 'evening',
    kind: 'Traditional · Daily Table Prayer',
    note: 'A prayer of thanksgiving after a meal, remembering the faithful departed.',
    sortOrder: 3,
    text: [
      'We give thee thanks for all thy benefits, Almighty God, who livest and reignest for ever. And may the souls of the faithful departed, through the mercy of God, rest in peace. Amen.',
    ],
  },
  {
    slug: 'eternal-rest',
    title: 'Eternal Rest',
    category: 'evening',
    kind: 'Traditional · For the Faithful Departed',
    note: 'A quiet remembrance of loved ones who have gone before us.',
    sortOrder: 4,
    text: [
      '(Call to mind the loved ones and souls you wish to entrust to God’s mercy.)',
      'Eternal rest grant unto them, O Lord, and let perpetual light shine upon them. May they rest in peace. Amen.',
      'May their souls and the souls of all the faithful departed, through the mercy of God, rest in peace. Amen.',
    ],
  },
  {
    slug: 'the-angelus',
    title: 'The Angelus',
    category: 'devotion',
    kind: 'Traditional Marian Devotion',
    note: 'Traditionally prayed at morning, noon, and evening.',
    sortOrder: 1,
    text: [
      'The Angel of the Lord declared unto Mary: and she conceived of the Holy Spirit.',
      'Hail Mary, full of grace, the Lord is with thee. Blessed art thou among women, and blessed is the fruit of thy womb, Jesus. Holy Mary, Mother of God, pray for us sinners, now and at the hour of our death. Amen.',
      'Behold the handmaid of the Lord: be it done unto me according to thy word.',
      'Hail Mary…',
      'And the Word was made Flesh: and dwelt among us.',
      'Hail Mary…',
      'Pray for us, O holy Mother of God, that we may be made worthy of the promises of Christ.',
      '(Let us pray.)',
      'Pour forth, we beseech thee, O Lord, thy grace into our hearts; that we, to whom the incarnation of Christ, thy Son, was made known by the message of an angel, may by his Passion and Cross be brought to the glory of his Resurrection, through the same Christ our Lord. Amen.',
    ],
  },
  {
    slug: 'regina-caeli',
    title: 'Regina Caeli',
    category: 'devotion',
    kind: 'Traditional · Eastertide',
    note: 'Prayed during the Easter season in place of The Angelus.',
    sortOrder: 2,
    text: [
      'Queen of Heaven, rejoice, alleluia.',
      'For he whom you did merit to bear, alleluia.',
      'Has risen, as he said, alleluia.',
      'Pray for us to God, alleluia.',
      'Rejoice and be glad, O Virgin Mary, alleluia, for the Lord has truly risen, alleluia.',
      '(Let us pray.)',
      'O God, who gave joy to the world through the resurrection of thy Son, our Lord Jesus Christ, grant, we beseech thee, that through the intercession of the Virgin Mary, his Mother, we may obtain the joys of everlasting life. Through the same Christ our Lord. Amen.',
    ],
  },
  {
    slug: 'memorare',
    title: 'The Memorare',
    category: 'devotion',
    kind: 'Traditional Marian Prayer',
    note: 'A prayer of trust in Mary’s intercession.',
    sortOrder: 3,
    text: [
      'Remember, O most gracious Virgin Mary, that never was it known that anyone who fled to thy protection, implored thy help, or sought thine intercession was left unaided.',
      'Inspired by this confidence, I fly unto thee, O Virgin of virgins, my mother; to thee do I come, before thee I stand, sinful and sorrowful. O Mother of the Word Incarnate, despise not my petitions, but in thy mercy hear and answer me. Amen.',
    ],
  },
  {
    slug: 'st-michael',
    title: 'Prayer to Saint Michael the Archangel',
    category: 'devotion',
    kind: 'Traditional · Pope Leo XIII',
    note: 'A prayer for protection against evil.',
    sortOrder: 4,
    text: [
      'Saint Michael the Archangel, defend us in battle. Be our protection against the wickedness and snares of the devil; may God rebuke him, we humbly pray; and do thou, O Prince of the heavenly host, by the power of God, cast into hell Satan and all the evil spirits who prowl about the world seeking the ruin of souls. Amen.',
    ],
  },
  {
    slug: 'anima-christi',
    title: 'Anima Christi',
    category: 'devotion',
    kind: 'Traditional · Eucharistic Devotion',
    note: 'A fourteenth-century prayer of thanksgiving after Holy Communion.',
    sortOrder: 5,
    text: [
      'Soul of Christ, sanctify me. Body of Christ, save me. Blood of Christ, inebriate me. Water from the side of Christ, wash me. Passion of Christ, strengthen me.',
      'O good Jesus, hear me. Within thy wounds hide me. Suffer me not to be separated from thee. From the malicious enemy defend me.',
      'In the hour of my death call me, and bid me come unto thee, that with thy saints I may praise thee for ever and ever. Amen.',
    ],
  },
  {
    slug: 'sub-tuum-praesidium',
    title: 'Sub Tuum Praesidium',
    category: 'devotion',
    kind: 'Traditional · Third-Century Marian Prayer',
    note: 'The oldest known prayer addressed directly to the Mother of God.',
    sortOrder: 6,
    text: [
      'We fly to thy patronage, O holy Mother of God; despise not our petitions in our necessities, but deliver us always from all dangers, O glorious and blessed Virgin. Amen.',
    ],
  },
  {
    slug: 'come-holy-spirit',
    title: 'Come, Holy Spirit',
    category: 'devotion',
    kind: 'Traditional · Pentecost Invocation',
    note: 'Prayed when seeking wisdom, strength, or peace of heart.',
    sortOrder: 7,
    text: [
      'Come, Holy Spirit, fill the hearts of thy faithful and kindle in them the fire of thy love.',
      'Send forth thy Spirit and they shall be created, and thou shalt renew the face of the earth.',
      '(Let us pray.)',
      'O God, who by the light of the Holy Spirit, didst instruct the hearts of the faithful, grant that by the same Holy Spirit we may be truly wise and ever enjoy his consolations. Through Christ our Lord. Amen.',
    ],
  },
  {
    slug: 'chaplet-of-divine-mercy',
    title: 'Chaplet of Divine Mercy',
    category: 'devotion',
    kind: 'Traditional · St Faustina Kowalska',
    note: 'Prayed on ordinary rosary beads, especially at three o’clock.',
    sortOrder: 8,
    text: [
      '(Begin with the Sign of the Cross, one Our Father, one Hail Mary, and the Apostles’ Creed.)',
      '(On the Our Father bead before each decade:)',
      'Eternal Father, I offer you the Body and Blood, Soul and Divinity of your dearly beloved Son, our Lord Jesus Christ, in atonement for our sins and those of the whole world.',
      '(On the ten Hail Mary beads of each decade:)',
      'For the sake of his sorrowful Passion, have mercy on us and on the whole world.',
      '(Repeat for all five decades, then conclude three times:)',
      'Holy God, Holy Mighty One, Holy Immortal One, have mercy on us and on the whole world.',
      'Jesus, I trust in you. Amen.',
    ],
  },
  {
    slug: 'our-father',
    title: 'Our Father',
    category: 'common',
    kind: 'Traditional',
    note: null,
    sortOrder: 1,
    text: [
      'Our Father, who art in heaven, hallowed be thy name; thy kingdom come; thy will be done on earth as it is in heaven.',
      'Give us this day our daily bread; and forgive us our trespasses, as we forgive those who trespass against us; and lead us not into temptation, but deliver us from evil. Amen.',
    ],
  },
  {
    slug: 'hail-mary',
    title: 'Hail Mary',
    category: 'common',
    kind: 'Traditional',
    note: null,
    sortOrder: 2,
    text: [
      'Hail Mary, full of grace, the Lord is with thee. Blessed art thou among women, and blessed is the fruit of thy womb, Jesus.',
      'Holy Mary, Mother of God, pray for us sinners, now and at the hour of our death. Amen.',
    ],
  },
  {
    slug: 'glory-be',
    title: 'Glory Be',
    category: 'common',
    kind: 'Traditional',
    note: null,
    sortOrder: 3,
    text: [
      'Glory be to the Father, and to the Son, and to the Holy Spirit. As it was in the beginning, is now, and ever shall be, world without end. Amen.',
    ],
  },
  {
    slug: 'hail-holy-queen',
    title: 'Hail, Holy Queen',
    category: 'common',
    kind: 'Traditional',
    note: null,
    sortOrder: 4,
    text: [
      'Hail, holy Queen, Mother of mercy, our life, our sweetness and our hope. To thee do we cry, poor banished children of Eve. To thee do we send up our sighs, mourning and weeping in this valley of tears.',
      'Turn then, most gracious advocate, thine eyes of mercy toward us, and after this our exile show unto us the blessed fruit of thy womb, Jesus. O clement, O loving, O sweet Virgin Mary. Amen.',
    ],
  },
  {
    slug: 'apostles-creed',
    title: 'The Apostles’ Creed',
    category: 'common',
    kind: 'Traditional · Profession of Faith',
    note: 'Prayed at the opening of the Rosary and in daily devotion.',
    sortOrder: 5,
    text: [
      'I believe in God, the Father almighty, Creator of heaven and earth, and in Jesus Christ, his only Son, our Lord, who was conceived by the Holy Spirit, born of the Virgin Mary, suffered under Pontius Pilate, was crucified, died and was buried; he descended into hell; on the third day he rose again from the dead; he ascended into heaven, and is seated at the right hand of God the Father almighty; from there he will come to judge the living and the dead.',
      'I believe in the Holy Spirit, the holy catholic Church, the communion of saints, the forgiveness of sins, the resurrection of the body, and life everlasting. Amen.',
    ],
  },
  {
    slug: 'act-of-faith',
    title: 'Act of Faith',
    category: 'common',
    kind: 'Traditional · Theological Virtues',
    note: null,
    sortOrder: 6,
    text: [
      'O my God, I firmly believe that you are one God in three divine Persons, Father, Son, and Holy Spirit. I believe that your divine Son became man and died for our sins, and that he will come to judge the living and the dead.',
      'I believe these and all the truths which the holy Catholic Church teaches, because you have revealed them, who can neither deceive nor be deceived. Amen.',
    ],
  },
  {
    slug: 'act-of-hope',
    title: 'Act of Hope',
    category: 'common',
    kind: 'Traditional · Theological Virtues',
    note: null,
    sortOrder: 7,
    text: [
      'O my God, relying on your infinite goodness and promises, I hope to obtain pardon of my sins, the help of your grace, and life everlasting, through the merits of Jesus Christ, my Lord and Redeemer. Amen.',
    ],
  },
  {
    slug: 'act-of-charity',
    title: 'Act of Charity',
    category: 'common',
    kind: 'Traditional · Theological Virtues',
    note: null,
    sortOrder: 8,
    text: [
      'O my God, I love you above all things, with my whole heart and soul, because you are all good and worthy of all my love. I love my neighbour as myself for the love of you. I forgive all who have injured me, and ask pardon of all whom I have injured. Amen.',
    ],
  },
];
