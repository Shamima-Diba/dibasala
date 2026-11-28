/**
 * Single source of truth for DIBASALA's legal and store pages (Bangla + English).
 *
 * Used twice:
 *  - in the app (LegalCenter.tsx, works offline because it is bundled), and
 *  - at build time by the `legalPages` Vite plugin, which renders the same
 *    content into static /privacy.html, /terms.html, /delete-account.html and
 *    /about.html. Play Console / App Store Connect need public URLs that open
 *    without running the app, and the deletion page must name the app.
 *
 * Keep this file free of React/DOM imports so Node can import it at build time.
 * Plain-text paragraphs only; "• " starts a bullet line.
 */

export const APP_NAME = 'DIBASALA'
export const SITE_URL = 'https://dibasala.vercel.app'
/** Public contact for privacy, deletion and support requests. */
export const CONTACT_EMAIL = 'dibashamima2008@gmail.com'
export const EFFECTIVE_DATE = { bn: '২৯ নভেম্বর ২০২৬', en: '29 November 2026' }

export type Bi = { bn: string; en: string }
export type LegalSection = { h: Bi; p: { bn: string[]; en: string[] } }
export type LegalDoc = { id: LegalId; slug: string; title: Bi; summary: Bi; sections: LegalSection[] }
export type LegalId = 'about' | 'privacy' | 'terms' | 'ai' | 'offline' | 'delete'

const s = (hbn: string, hen: string, bn: string[], en: string[]): LegalSection => ({ h: { bn: hbn, en: hen }, p: { bn, en } })

export const LEGAL_DOCS: LegalDoc[] = [
  {
    id: 'about', slug: 'about',
    title: { bn: 'DIBASALA সম্পর্কে', en: 'About DIBASALA' },
    summary: { bn: 'বাংলাদেশের শিক্ষার্থীদের জন্য সম্পূর্ণ বিনামূল্যের, কম-নেটে চলা শেখার অ্যাপ।', en: 'A completely free, low-data learning app for students in Bangladesh.' },
    sections: [
      s('আমরা কী করি', 'What we do', [
        'DIBASALA হলো NCTB পাঠ্যক্রম অনুযায়ী SSC (২০২৭) প্রস্তুতির একটি শিক্ষা অ্যাপ। এখানে পাঠ, MCQ কুইজ, সৃজনশীল (CQ) অনুশীলন, স্মার্ট রিভিশন, AI টিউটর, ইংরেজি বলার অনুশীলন (dibashala), বিনামূল্যের গবেষণা সহায়তা ও বিশ্ববিদ্যালয় ভর্তি মক টেস্ট আছে।',
        'অ্যাপটি কম দামের স্মার্টফোন ও ধীর ইন্টারনেটের কথা ভেবে বানানো: পাঠ একবার ডাউনলোড করলে অফলাইনেও পড়া ও কুইজ দেওয়া যায়।',
      ], [
        'DIBASALA is a learning app for SSC (2027) preparation aligned with the NCTB curriculum. It offers lessons, MCQ quizzes, creative-question (CQ) practice, smart revision, an AI tutor, English speaking practice (dibashala), free research help and university admission mock tests.',
        'It is built for low-cost smartphones and slow internet: download a course once and you can read lessons and take quizzes offline.',
      ]),
      s('সম্পূর্ণ বিনামূল্যে', 'Completely free', [
        'DIBASALA-তে কোনো ফি, বিজ্ঞাপন বা অ্যাপের ভেতরে কেনাকাটা নেই। "প্রিমিয়াম" সুবিধা টাকা দিয়ে নয়, পড়াশোনা করে অর্জিত টোকেন দিয়ে খোলে।',
      ], [
        'DIBASALA has no fees, no ads and no in-app purchases. "Premium" features unlock with tokens you earn by studying, never with money.',
      ]),
      s('কারা ব্যবহার করবে', 'Who it is for', [
        'মূলত ১৩–১৮ বছর বয়সী মাধ্যমিক শিক্ষার্থীরা। ১৮ বছরের কম হলে অভিভাবকের জ্ঞাতসারে ব্যবহার করো।',
        'DIBASALA স্বাধীন একটি উদ্যোগ; এটি NCTB, শিক্ষা বোর্ড বা কোনো বিশ্ববিদ্যালয়ের দাপ্তরিক অ্যাপ নয়। পরীক্ষার সময়সূচি ও নিয়মের জন্য সবসময় দাপ্তরিক বিজ্ঞপ্তি দেখে নাও।',
      ], [
        'Mainly secondary students aged 13–18. If you are under 18, please use it with a parent or guardian\'s knowledge.',
        'DIBASALA is an independent project. It is not an official app of NCTB, the Education Boards or any university. Always confirm exam dates and rules with official notices.',
      ]),
      s('যোগাযোগ', 'Contact', [
        `প্রশ্ন, ভুল ধরিয়ে দেওয়া বা সহায়তার জন্য ইমেইল করো: ${CONTACT_EMAIL}`,
        `ওয়েবসাইট: ${SITE_URL}`,
      ], [
        `For questions, corrections or support, email: ${CONTACT_EMAIL}`,
        `Website: ${SITE_URL}`,
      ]),
    ],
  },
  {
    id: 'privacy', slug: 'privacy',
    title: { bn: 'গোপনীয়তা নীতি', en: 'Privacy Policy' },
    summary: { bn: 'আমরা কোন তথ্য রাখি, কেন রাখি, আর তুমি কীভাবে দেখতে বা মুছে ফেলতে পারো।', en: 'What we store, why, and how you can see or delete it.' },
    sections: [
      s('সংক্ষেপে', 'In short', [
        '• আমরা শুধু শেখার জন্য দরকারি তথ্য রাখি।',
        '• কোনো বিজ্ঞাপন নেই, কোনো ট্র্যাকিং/অ্যানালিটিক্স নেই, তোমার তথ্য আমরা কখনো বিক্রি করি না।',
        '• অ্যাপের "প্রোফাইল" থেকে যেকোনো সময় নিজের সব তথ্য ডাউনলোড বা অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলতে পারো।',
      ], [
        '• We only keep what is needed for learning.',
        '• No ads, no tracking or analytics, and we never sell your data.',
        '• From "Profile" in the app you can download all your data or permanently delete your account at any time.',
      ]),
      s('আমরা কী তথ্য সংগ্রহ করি', 'Information we collect', [
        '• অ্যাকাউন্ট: ইমেইল ঠিকানা ও পাসওয়ার্ড (পাসওয়ার্ড এনক্রিপ্ট করা হ্যাশ হিসেবে রাখা হয়, আমরা দেখতে পারি না)।',
        '• প্রোফাইল (ঐচ্ছিক): নাম, শ্রেণি, পছন্দের ভাষা।',
        '• শেখার তথ্য: কোন পাঠ শেষ করেছ, কুইজ ও মক টেস্টের উত্তর ও ফল, রিভিশন কার্ড, XP, ধারাবাহিকতা, টোকেন ও ব্যাজ।',
        '• AI ব্যবহার: AI টিউটর, ইংরেজি অনুশীলন ও গবেষণায় তুমি যে লেখা পাঠাও এবং যে উত্তর আসে, আর দৈনিক ব্যবহারের হিসাব।',
        '• ভয়েস: কথা বলার অনুশীলনে তোমার ফোন/ব্রাউজারের নিজস্ব স্পিচ রিকগনিশন (যেমন Google) কথাকে লেখায় রূপান্তর করে। DIBASALA কোনো অডিও পায় না বা রাখে না — শুধু রূপান্তরিত লেখাটি রাখা হয়।',
        '• আমরা লোকেশন, কন্টাক্ট, ছবি, ফোন নম্বর বা ডিভাইস আইডি সংগ্রহ করি না।',
      ], [
        '• Account: email address and password (stored only as an encrypted hash that we cannot read).',
        '• Profile (optional): name, class and preferred language.',
        '• Learning data: lessons completed, quiz and mock-test answers and scores, revision cards, XP, streaks, tokens and badges.',
        '• AI use: the text you send to the AI tutor, English practice and research, the answers returned, and daily usage counts.',
        '• Voice: in speaking practice, your phone/browser\'s own speech recognition (for example Google) turns speech into text. DIBASALA never receives or stores audio — only the recognised text.',
        '• We do not collect location, contacts, photos, phone numbers or device identifiers.',
      ]),
      s('কেন ব্যবহার করি', 'Why we use it', [
        'শুধু এই কাজগুলোর জন্য: তোমাকে সাইন ইন করানো, অগ্রগতি সংরক্ষণ ও বিভিন্ন ডিভাইসে সিঙ্ক, কুইজ মূল্যায়ন ও রিভিশন সাজানো, AI উত্তর তৈরি, অপব্যবহার ঠেকাতে দৈনিক সীমা প্রয়োগ, এবং অ্যাপের নিরাপত্তা বজায় রাখা।',
        'তোমার তথ্য দিয়ে বিজ্ঞাপন দেখানো, প্রোফাইলিং বা মার্কেটিং করা হয় না।',
      ], [
        'Only to: sign you in, save and sync your progress across devices, grade quizzes and schedule revision, generate AI answers, enforce daily limits that prevent abuse, and keep the service secure.',
        'Your data is never used for advertising, profiling or marketing.',
      ]),
      s('কার কাছে যায় (সেবা প্রদানকারী)', 'Who processes it (service providers)', [
        '• Supabase — ডেটাবেস ও সাইন-ইন (তথ্য এনক্রিপ্টেড সংযোগে সংরক্ষিত)।',
        '• Vercel — ওয়েবসাইট হোস্টিং।',
        '• Google Gemini API — তুমি AI-কে যে প্রশ্ন পাঠাও তা উত্তর তৈরির জন্য Google-এর কাছে যায়; তোমার নাম বা ইমেইল পাঠানো হয় না।',
        '• Wikipedia, Crossref ও DOAJ — গবেষণা খোঁজে শুধু তোমার সার্চ লেখাটি পাঠানো হয়।',
        'এই প্রতিষ্ঠানগুলো বাংলাদেশের বাইরে সার্ভার ব্যবহার করতে পারে। তারা শুধু আমাদের হয়ে সেবা দিতে তথ্য প্রক্রিয়া করে।',
      ], [
        '• Supabase — database and sign-in (data stored over encrypted connections).',
        '• Vercel — website hosting.',
        '• Google Gemini API — the question you send to the AI is sent to Google to generate an answer; your name and email are not sent.',
        '• Wikipedia, Crossref and DOAJ — research searches send only your search text.',
        'These providers may use servers outside Bangladesh. They process data only to provide the service for us.',
      ]),
      s('ফোনে কী থাকে (অফলাইন)', 'What stays on your phone (offline)', [
        'ডাউনলোড করা পাঠ, অফলাইনে দেওয়া কুইজের উত্তর ও পছন্দ (ভাষা, থিম) তোমার ফোনের ব্রাউজার স্টোরেজে থাকে। ব্রাউজারের ডেটা মুছলে বা অ্যাপ আনইনস্টল করলে এগুলো মুছে যায়।',
      ], [
        'Downloaded lessons, quiz answers made offline and preferences (language, theme) are kept in your phone\'s browser storage. Clearing browser data or uninstalling the app removes them.',
      ]),
      s('কতদিন রাখি', 'How long we keep it', [
        'অ্যাকাউন্ট চালু থাকা পর্যন্ত। অ্যাকাউন্ট মুছলে লাইভ ডেটাবেস থেকে সব তথ্য সঙ্গে সঙ্গে মুছে যায়; নিরাপত্তা ব্যাকআপ থেকে সর্বোচ্চ ৩০ দিনের মধ্যে স্বয়ংক্রিয়ভাবে মুছে যায়।',
        'শুধু AI চ্যাট ইতিহাস আলাদাভাবেও মুছতে পারো (প্রোফাইল → "AI চ্যাটের ইতিহাস মুছে ফেলো")।',
      ], [
        'For as long as your account exists. When you delete your account, everything is removed from the live database immediately and disappears from security backups automatically within 30 days.',
        'You can also delete just your AI chat history (Profile → "Delete AI chat history").',
      ]),
      s('তোমার অধিকার', 'Your rights', [
        'বাংলাদেশের ব্যক্তিগত উপাত্ত সুরক্ষা আইন অনুযায়ী তোমার নিজের তথ্য দেখা, সংশোধন, কপি (পোর্টেবিলিটি) এবং মুছে ফেলার অধিকার আছে। অ্যাপের "প্রোফাইল" থেকে তুমি নিজেই: নাম ও শ্রেণি সংশোধন, "আমার সব ডেটা ডাউনলোড" (JSON ফাইল) এবং "অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলো" ব্যবহার করতে পারো। অন্য কোনো অনুরোধে ইমেইল করো; ৩০ দিনের মধ্যে উত্তর দেওয়া হবে।',
      ], [
        'Under Bangladesh\'s personal data protection law you have the right to access, correct, obtain a copy of (portability) and delete your data. In the app\'s "Profile" you can do this yourself: edit your name and class, "Download all my data" (a JSON file) and "Delete account permanently". For anything else, email us; we reply within 30 days.',
      ]),
      s('শিশুদের গোপনীয়তা', 'Children\'s privacy', [
        'DIBASALA ১৩ বছর বা তার বেশি বয়সী শিক্ষার্থীদের জন্য। ১৩ বছরের কম বয়সী কারো অ্যাকাউন্ট আছে জানলে আমাদের জানাও, আমরা তা মুছে দেব। ১৮ বছরের কম হলে অভিভাবকের সম্মতি নিয়ে ব্যবহার করো।',
      ], [
        'DIBASALA is for students aged 13 and over. If you learn that someone under 13 has an account, tell us and we will delete it. Users under 18 should have a parent or guardian\'s consent.',
      ]),
      s('নিরাপত্তা', 'Security', [
        'সব সংযোগ HTTPS-এ এনক্রিপ্টেড। ডেটাবেসে প্রত্যেক শিক্ষার্থী শুধু নিজের তথ্য দেখতে পারে (Row Level Security)। পাসওয়ার্ড কখনো সাধারণ লেখায় রাখা হয় না।',
      ], [
        'All connections use HTTPS encryption. In the database each learner can only read their own data (Row Level Security). Passwords are never stored in plain text.',
      ]),
      s('পরিবর্তন ও যোগাযোগ', 'Changes and contact', [
        `নীতিতে বড় পরিবর্তন হলে অ্যাপে জানানো হবে। কার্যকর তারিখ: ${EFFECTIVE_DATE.bn}। যোগাযোগ: ${CONTACT_EMAIL}`,
      ], [
        `We will announce significant changes in the app. Effective date: ${EFFECTIVE_DATE.en}. Contact: ${CONTACT_EMAIL}`,
      ]),
    ],
  },
  {
    id: 'terms', slug: 'terms',
    title: { bn: 'ব্যবহারের শর্তাবলি', en: 'Terms & Conditions' },
    summary: { bn: 'DIBASALA ব্যবহারের সহজ নিয়ম।', en: 'The simple rules for using DIBASALA.' },
    sections: [
      s('সম্মতি', 'Agreement', [
        'DIBASALA ব্যবহার করলে তুমি এই শর্তাবলি ও গোপনীয়তা নীতি মেনে নিচ্ছ। ১৮ বছরের কম হলে অভিভাবকের সাথে এগুলো পড়ে নাও।',
      ], [
        'By using DIBASALA you accept these terms and the Privacy Policy. If you are under 18, please read them with a parent or guardian.',
      ]),
      s('বিনামূল্যের সেবা', 'Free service', [
        'DIBASALA বিনামূল্যে দেওয়া হয়, কোনো পেমেন্ট নেওয়া হয় না। টোকেন ও XP-এর কোনো আর্থিক মূল্য নেই; এগুলো কেনা, বিক্রি বা টাকায় বদলানো যায় না।',
        'সবার জন্য সেবা চালু রাখতে AI প্রশ্ন, গবেষণা ও মক টেস্টে দৈনিক সীমা আছে।',
      ], [
        'DIBASALA is provided free of charge; no payments are taken. Tokens and XP have no monetary value and cannot be bought, sold or exchanged for money.',
        'Daily limits on AI questions, research and mock tests keep the service available for everyone.',
      ]),
      s('তোমার দায়িত্ব', 'Your responsibilities', [
        '• নিজের অ্যাকাউন্টের পাসওয়ার্ড গোপন রাখো; পরিবারের সাথে শেয়ার করা ফোনে কাজ শেষে সাইন আউট করো।',
        '• অন্যকে হয়রানি, ঘৃণা ছড়ানো, অবৈধ বা অশ্লীল বিষয় পাঠানো, অন্যের তথ্য দেওয়া, বা সিস্টেম ভাঙার চেষ্টা করবে না।',
        '• AI-কে নিজের বা অন্যের ব্যক্তিগত তথ্য (ফোন নম্বর, ঠিকানা) দেবে না।',
        'নিয়ম ভাঙলে অ্যাকাউন্ট সাময়িক বা স্থায়ীভাবে বন্ধ করা হতে পারে।',
      ], [
        '• Keep your password private; sign out after use on a shared family phone.',
        '• Do not harass others, spread hate, send illegal or obscene content, share other people\'s data, or try to break the system.',
        '• Do not give the AI your own or anyone else\'s personal details (phone numbers, addresses).',
        'Breaking these rules may lead to temporary or permanent suspension.',
      ]),
      s('শিক্ষাগত বিষয়বস্তু', 'Educational content', [
        'পাঠ ও প্রশ্ন NCTB পাঠ্যক্রম অনুসরণ করে তৈরি, কিন্তু DIBASALA কোনো সরকারি প্রতিষ্ঠানের সাথে যুক্ত নয়। AI-তৈরি প্রশ্ন শিক্ষক যাচাইয়ের পরেই প্রকাশিত হয়, তবুও ভুল থাকতে পারে — ভুল পেলে জানাও। পাঠ্যবই ও শিক্ষকের নির্দেশনাই চূড়ান্ত।',
        'বাইরের লিংক (যেমন Wikipedia, PhET) তৃতীয় পক্ষের সাইট; তাদের বিষয়বস্তু ও নীতির দায় তাদের।',
      ], [
        'Lessons and questions follow the NCTB curriculum, but DIBASALA is not affiliated with any government body. AI-generated questions are published only after teacher review, yet mistakes can remain — please report them. Your textbook and teachers are the final authority.',
        'External links (for example Wikipedia, PhET) are third-party sites; their content and policies are their responsibility.',
      ]),
      s('দায় সীমাবদ্ধতা', 'Limitation of liability', [
        'সেবাটি "যেমন আছে" ভিত্তিতে দেওয়া হয়। সবসময় চালু থাকবে বা কোনো পরীক্ষার ফল নিশ্চিত করবে — এমন নিশ্চয়তা দেওয়া হয় না। আইনে অনুমোদিত সীমা পর্যন্ত, অ্যাপ ব্যবহারের কারণে কোনো পরোক্ষ ক্ষতির দায় DIBASALA নেবে না।',
      ], [
        'The service is provided "as is". We do not guarantee it will always be available or that it will secure any exam result. To the extent permitted by law, DIBASALA is not liable for indirect losses arising from use of the app.',
      ]),
      s('অ্যাকাউন্ট বন্ধ ও আইন', 'Termination and law', [
        'তুমি যেকোনো সময় প্রোফাইল থেকে অ্যাকাউন্ট মুছে ফেলতে পারো। এই শর্তাবলি বাংলাদেশের আইন অনুযায়ী পরিচালিত।',
        `কার্যকর তারিখ: ${EFFECTIVE_DATE.bn}। যোগাযোগ: ${CONTACT_EMAIL}`,
      ], [
        'You can delete your account from Profile at any time. These terms are governed by the laws of Bangladesh.',
        `Effective date: ${EFFECTIVE_DATE.en}. Contact: ${CONTACT_EMAIL}`,
      ]),
    ],
  },
  {
    id: 'ai', slug: 'ai-disclaimer',
    title: { bn: 'AI ব্যবহারের সতর্কতা', en: 'AI Disclaimer' },
    summary: { bn: 'AI সাহায্য করে, কিন্তু ভুলও করতে পারে।', en: 'AI helps, but it can make mistakes.' },
    sections: [
      s('AI কী করে', 'What the AI does', [
        'AI টিউটর, ইংরেজি অনুশীলন, সৃজনশীল উত্তর যাচাই ও গবেষণার উত্তর Google Gemini নামের একটি ভাষা-মডেল দিয়ে তৈরি হয়। এগুলো স্বয়ংক্রিয় — কোনো মানুষ শিক্ষক তাৎক্ষণিকভাবে লিখছেন না।',
      ], [
        'Answers from the AI tutor, English practice, creative-answer feedback and research are generated by a language model (Google Gemini). They are automatic — no human teacher is writing them in real time.',
      ]),
      s('ভুল হতে পারে', 'It can be wrong', [
        '• AI-এর উত্তর ভুল, অসম্পূর্ণ বা পুরনো হতে পারে। গুরুত্বপূর্ণ তথ্য পাঠ্যবই বা শিক্ষকের সাথে মিলিয়ে নাও।',
        '• AI-দেওয়া নম্বর শুধু অনুশীলনের অনুমান; বোর্ড পরীক্ষার নম্বর এর চেয়ে আলাদা হতে পারে।',
        '• গবেষণার উত্তরের সাথে উৎস দেখানো হয়; মূল উৎস খুলে যাচাই করো।',
      ], [
        '• AI answers can be wrong, incomplete or outdated. Check important facts against your textbook or teacher.',
        '• Marks suggested by the AI are practice estimates only; real board marks may differ.',
        '• Research answers show their sources; open the original source to verify.',
      ]),
      s('নিরাপদ ব্যবহার', 'Safe use', [
        'AI-কে ব্যক্তিগত তথ্য দিও না। স্বাস্থ্য, আইন বা মানসিক সংকটের মতো বিষয়ে AI-এর উপর নির্ভর না করে বিশ্বস্ত বড়দের বা পেশাদারের সাহায্য নাও। জরুরি প্রয়োজনে জাতীয় জরুরি সেবা ৯৯৯-এ ফোন করো।',
        'AI প্রশ্নের দৈনিক সীমা আছে (AI টিউটরে দিনে ১০টি)।',
      ], [
        'Do not share personal information with the AI. For health, legal or emotional crises, do not rely on the AI — talk to a trusted adult or a professional. In an emergency call the national emergency service 999.',
        'AI questions have a daily limit (10 per day for the AI tutor).',
      ]),
    ],
  },
  {
    id: 'offline', slug: 'offline',
    title: { bn: 'অফলাইন ব্যবহারের নির্দেশনা', en: 'Offline Use Notice' },
    summary: { bn: 'নেট ছাড়া কী চলে, কী চলে না।', en: 'What works without internet, and what does not.' },
    sections: [
      s('নেট ছাড়া যা চলে', 'Works offline', [
        '• "অফলাইন" থেকে ডাউনলোড করা কোর্সের পাঠ ও কুইজ।',
        '• সৃজনশীল প্রশ্নের নিজে-যাচাই অনুশীলন (একবার খোলা হলে)।',
        '• ইংরেজি Listening অনুশীলন, SSC কাউন্টডাউন ও আজকের পরিকল্পনা।',
        'অফলাইনে দেওয়া কুইজ ও শেষ করা পাঠ ফোনে জমা থাকে, নেট ফিরলে নিজে থেকেই সিঙ্ক হয় এবং তখন XP যোগ হয়।',
      ], [
        '• Lessons and quizzes of courses downloaded from "Offline".',
        '• Self-check creative-question practice (once opened).',
        '• English listening practice, the SSC countdown and today\'s plan.',
        'Quizzes taken and lessons finished offline are stored on the phone and sync automatically when you are back online; XP is added then.',
      ]),
      s('নেট লাগে', 'Needs internet', [
        'সাইন ইন, AI টিউটর, স্পিকিং অনুশীলন, গবেষণা, ভর্তি মক টেস্ট, রিভিশন কার্ড যাচাই এবং নতুন কোর্স ডাউনলোড।',
      ], [
        'Sign-in, AI tutor, speaking practice, research, admission mock tests, grading revision cards and downloading new courses.',
      ]),
      s('সতর্কতা', 'Please note', [
        '• সিঙ্ক হওয়ার আগে ব্রাউজারের ডেটা মুছলে বা অ্যাপ আনইনস্টল করলে জমা থাকা কাজ হারিয়ে যাবে।',
        '• ডাউনলোড ফোনের জায়গা নেয় (প্রতি কোর্স সাধারণত ১ MB-এর কম)। "অফলাইন" থেকে যেকোনো সময় মুছতে পারো।',
        '• ডাউনলোড করা পাঠ পুরনো হতে পারে; অনলাইনে এলে অ্যাপ নিজে থেকে হালনাগাদ খোঁজে।',
      ], [
        '• Clearing browser data or uninstalling before sync will lose unsynced work.',
        '• Downloads use phone storage (usually under 1 MB per course). Remove them anytime from "Offline".',
        '• Downloaded lessons may be out of date; the app checks for updates when you are online.',
      ]),
    ],
  },
  {
    id: 'delete', slug: 'delete-account',
    title: { bn: 'অ্যাকাউন্ট ও তথ্য মুছে ফেলা', en: 'Delete your account and data' },
    summary: { bn: 'DIBASALA অ্যাকাউন্ট ও সব তথ্য স্থায়ীভাবে মুছে ফেলার উপায়।', en: 'How to permanently delete your DIBASALA account and all its data.' },
    sections: [
      s('অ্যাপ থেকে (সবচেয়ে দ্রুত)', 'From the app (fastest)', [
        '১. DIBASALA অ্যাপ বা ওয়েবসাইট খোলো এবং সাইন ইন করো।',
        '২. নিচের মেনু থেকে "প্রোফাইল" ট্যাপ করো।',
        '৩. "অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলো" ট্যাপ করো।',
        '৪. নিরাপত্তার জন্য পাসওয়ার্ড আবার দাও এবং নিশ্চিত করতে DELETE লেখো।',
        'অ্যাকাউন্ট সঙ্গে সঙ্গে মুছে যাবে এবং তুমি সাইন আউট হয়ে যাবে।',
      ], [
        '1. Open the DIBASALA app or website and sign in.',
        '2. Tap "Profile" in the bottom menu.',
        '3. Tap "Delete account permanently".',
        '4. For safety, re-enter your password and type DELETE to confirm.',
        'Your account is deleted immediately and you are signed out.',
      ]),
      s('অ্যাপ ছাড়া (ওয়েবে)', 'Without the app (on the web)', [
        `যেকোনো ব্রাউজারে ${SITE_URL} খুলে সাইন ইন করো এবং ওপরের একই ধাপ অনুসরণ করো — অ্যাপ ইনস্টল করা লাগবে না।`,
        `পাসওয়ার্ড ভুলে গেলে বা সাইন ইন করতে না পারলে, যে ইমেইলে অ্যাকাউন্ট খুলেছিলে সেখান থেকে ${CONTACT_EMAIL} ঠিকানায় "Delete my DIBASALA account" বিষয় লিখে ইমেইল করো। পরিচয় নিশ্চিত করে ৭ দিনের মধ্যে অ্যাকাউন্ট মুছে দেওয়া হবে।`,
      ], [
        `Open ${SITE_URL} in any browser, sign in and follow the same steps above — no app install needed.`,
        `If you forgot your password or cannot sign in, email ${CONTACT_EMAIL} from the address you registered with, subject "Delete my DIBASALA account". We verify it is you and delete the account within 7 days.`,
      ]),
      s('কী মুছে যায়', 'What is deleted', [
        'অ্যাকাউন্ট (ইমেইল ও পাসওয়ার্ড), প্রোফাইল, সব শেখার অগ্রগতি, কুইজ ও মক টেস্টের ফল, রিভিশন কার্ড, XP, টোকেন, ব্যাজ, AI চ্যাট ও গবেষণার ইতিহাস — সব স্থায়ীভাবে মুছে যায়। এটি ফেরত আনা যায় না।',
        'লাইভ ডেটাবেস থেকে তথ্য সঙ্গে সঙ্গে মুছে যায়; এনক্রিপ্টেড নিরাপত্তা ব্যাকআপ থেকে সর্বোচ্চ ৩০ দিনের মধ্যে স্বয়ংক্রিয়ভাবে মুছে যায়। কোনো তথ্য আমরা রেখে দিই না।',
        'শিক্ষক হিসেবে তুমি কোনো প্রশ্ন অনুমোদন করে থাকলে প্রশ্নটি থাকবে, কিন্তু তোমার নাম/আইডি সরিয়ে ফেলা হবে।',
        'ফোনে ডাউনলোড করা পাঠ মুছতে ব্রাউজারের সাইট ডেটা মুছে দাও বা অ্যাপ আনইনস্টল করো।',
      ], [
        'Your account (email and password), profile, all learning progress, quiz and mock-test results, revision cards, XP, tokens, badges, AI chat and research history are all permanently deleted. This cannot be undone.',
        'Data is removed from the live database immediately and is automatically purged from encrypted security backups within 30 days. We keep nothing else.',
        'If you approved questions as a teacher, the questions remain but your name/ID is removed from them.',
        'To remove lessons downloaded on your phone, clear the site data in your browser or uninstall the app.',
      ]),
      s('শুধু কিছু তথ্য মুছতে চাইলে', 'Delete only some data', [
        'প্রোফাইল → "AI চ্যাটের ইতিহাস মুছে ফেলো" দিয়ে শুধু AI চ্যাট মুছতে পারো, অ্যাকাউন্ট থাকবে। মোছার আগে "আমার সব ডেটা ডাউনলোড" দিয়ে কপি রেখে দিতে পারো।',
      ], [
        'Profile → "Delete AI chat history" removes only AI chats and keeps your account. Before deleting, you can keep a copy with "Download all my data".',
      ]),
    ],
  },
]

export function legalDoc(id: LegalId): LegalDoc {
  const d = LEGAL_DOCS.find(x => x.id === id)
  if (!d) throw new Error(`unknown legal doc ${id}`)
  return d
}

/** Static HTML (both languages) for the public store URLs. Escapes all text. */
export function renderLegalHtml(doc: LegalDoc): string {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const link = (t: string) => esc(t)
    .replace(new RegExp(esc(CONTACT_EMAIL).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), `<a href="mailto:${esc(CONTACT_EMAIL)}">${esc(CONTACT_EMAIL)}</a>`)
    .replace(new RegExp(SITE_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), `<a href="${SITE_URL}/">${SITE_URL}</a>`)
  const body = (lang: 'bn' | 'en') => doc.sections.map(sec => {
    const lines = sec.p[lang]
    const out: string[] = [`<h2>${esc(sec.h[lang])}</h2>`]
    let inList = false
    for (const l of lines) {
      if (l.startsWith('• ')) { if (!inList) { out.push('<ul>'); inList = true } out.push(`<li>${link(l.slice(2))}</li>`) }
      else { if (inList) { out.push('</ul>'); inList = false } out.push(`<p>${link(l)}</p>`) }
    }
    if (inList) out.push('</ul>')
    return out.join('\n')
  }).join('\n')
  const nav = LEGAL_DOCS.filter(d => d.id !== 'ai' && d.id !== 'offline').map(d => `<a href="/${d.slug}">${esc(d.title.bn)}</a>`).join(' · ')
  return `<!doctype html>
<html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(doc.title.bn)} · ${esc(doc.title.en)} — ${APP_NAME}</title>
<meta name="description" content="${esc(doc.summary.en)}">
<meta name="theme-color" content="#5b3fd6"><link rel="icon" href="/favicon.png">
<style>
:root{color-scheme:light dark;--ink:#1d2033;--muted:#555b70;--bg:#f6f7fb;--card:#fff;--line:#e3e5ee;--brand:#5b3fd6}
@media(prefers-color-scheme:dark){:root{--ink:#eceef6;--muted:#b4b9c9;--bg:#0f1218;--card:#171b24;--line:#2a2f3d;--brand:#a99afc}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.7 'Hind Siliguri','Noto Sans Bengali',system-ui,sans-serif}
main{max-width:760px;margin:0 auto;padding:20px 16px 48px}header{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.logo{font-weight:800;font-size:20px;color:var(--brand);text-decoration:none}nav{font-size:14px;margin:6px 0 18px;line-height:2}nav a,a{color:var(--brand)}
article{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 18px 8px;margin:14px 0}
h1{font-size:24px;line-height:1.4;margin:6px 0}h2{font-size:18px;line-height:1.45;margin:20px 0 6px}p,li{color:var(--ink)}ul{padding-left:22px}
.sum{color:var(--muted);margin:0 0 6px}.lang{font-size:13px;font-weight:700;color:var(--muted);letter-spacing:.04em;text-transform:uppercase}
footer{color:var(--muted);font-size:14px;margin-top:18px}
</style></head><body><main>
<header><a class="logo" href="/">${APP_NAME}</a></header>
<nav>${nav}</nav>
<article lang="bn"><div class="lang">বাংলা</div><h1>${esc(doc.title.bn)}</h1><p class="sum">${esc(doc.summary.bn)}</p>
${body('bn')}</article>
<article lang="en"><div class="lang">English</div><h1>${esc(doc.title.en)}</h1><p class="sum">${esc(doc.summary.en)}</p>
${body('en')}</article>
<footer>${APP_NAME} · ${esc(EFFECTIVE_DATE.en)} · <a href="mailto:${esc(CONTACT_EMAIL)}">${esc(CONTACT_EMAIL)}</a></footer>
</main></body></html>
`
}
