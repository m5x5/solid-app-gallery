// Facts about apps' data that the journeys' request files don't say, each with where it was read: the app's public
// source code at the commit the journey was made with, or the app's own public JavaScript where there is no repository.
// One entry per kind of file. What could not be found out is not here, and the page then says "not known".

/** Why another app can't simply read it: `locked` = encrypted, `json` = no vocabulary, `file` = a picture or any other file. */
export type How = "rdf" | "locked" | "json" | "file";
/** Field name in the file → the plain word for it (see WORDS in fields.ts) and its type. */
type KnownFields = Record<string, [word: string, type: string]>;
export type Known = {
  app: string; // the journey's short name
  at: RegExp;
  /** One of the shared kinds in lookup.ts … */
  kind?: string;
  /** … or a kind only this app has. */
  own?: string;
  how: How;
  note?: string;
  /** Empty: the same files as in another entry, read all at once. */
  fields?: KnownFields;
  /** Where this app means something else by a property than the word in fields.ts says. */
  words?: Record<string, string>;
  source: string;
};

const SOLIDPOD = "https://github.com/anusii/solidpod/blob/7f5b70a2cec473f6ff28b096835bd6cd052b5764/lib/src/solid/";
const PROXION = "https://github.com/cafeTechne/proxion-messenger/blob/a0f895fb4fc518eb45603eb2de5f8a0e334cd41c/web/";
const LEPTUM = "https://github.com/m5x5/leptum/blob/7c2bba1acf992910e44dcb59d55a9a841085d996/lib/solidRdf/";
const FOCUS = "https://github.com/NoelDeMartin/solid-focus/blob/ecdef05e5d267e81c12a04e20f7ff6e2a5cfb783/src/models/";
const HELLO = "https://github.com/0dataapp/hello/blob/40bae54201ee1d5976ce6456e8a7bef237683622/solid/solid-rest-api/solid.js";
const TIRED = "https://github.com/solidcouch/tiredbike/blob/0844da28a65d51a19c4f6609932229da5290d688/src/";
const BOOKLICE = "https://github.com/scenaristeur/booklice/blob/87bebd8592801a2371c0c0606ac74681a3c19625/src/plugins/vue-solid.js";
const SHARE = "https://github.com/pondersource/Android-Solid-Services/blob/afe7cd994320404c4731f7d3cb227523336c3400/api/src/main/java/com/erfangholami/androidsolidservices/api/";
const PODCAL = "https://github.com/zerolimit-es/solid-scheduler/blob/50ef37be2c9e25466ee7bb3144d98e3fc9713f96/solid-scheduler-backend/src/services/solid.js";
const PRISM = "https://github.com/insano10/podbay/blob/5bbf59ef5633db02ff156b5d5db0ac459a6c93b8/apps/prism/src/podbay/prism/pod.cljs";
const GALLERY = "https://github.com/m5x5/solid-app-gallery/blob/42eceb7b97474a7d29df573c16a4f644e7f80cea/src/lib/";
const PODSTA = "https://github.com/TeebooTed/Podsta/blob/8f1d6260b3f1b2b29b2c7213c92faf7fa90654bf/src/lib/";
// No public repository: the public JavaScript of the running app, file and function or line in the formatted copy.
const SYNARA = "Synara’s public JavaScript, index-cbMxwmrn.js, function t2 (reads all four kinds of events)";
const POD_DRIVE = "Pod Drive’s public JavaScript, index-p5t7wUm_.js, function y2 (reads the inbox)";

const text = "string", when = "dateTime", num = "decimal", link = "IRI";

export const KNOWN: Known[] = [
  // --- Tasks, contacts: one JSON text inside an encrypted Turtle file
  { app: "todopod", at: /todopod\/data\/(todo|done|\{list\})\.ttl$/, kind: "Tasks", how: "locked", note: "All tasks are one JSON text in an encrypted file", source: "https://github.com/gjwgit/todopod/blob/b9d4c3dabdc89d5481ce8c7ad8f5217603cf86af/lib/models/task.dart#L102",
    fields: { description: ["Name or title", text], completed: ["Status", "boolean"], priority: ["Priority", text], completionDate: ["Done on", when], creationDate: ["Created", when], notes: ["Description", text], projects: ["Projects", text], contexts: ["Tags", text], duration: ["Duration", text], dueDate: ["Due", when] } },
  { app: "rolopod", at: /rolopod\/data\/(\{book\}|index)\.ttl$/, kind: "People and contacts", how: "locked", note: "Each address book is one JSON text in an encrypted file", source: "https://github.com/gjwgit/rolopod/blob/75e3ebc2a5c2a0defb3a484f45f274917d10d81b/lib/models/contact.dart#L173",
    fields: { displayName: ["Name or title", text], firstName: ["First name", text], lastName: ["Last name", text], nickname: ["Nickname", text], organisation: ["Organisation", text], jobTitle: ["Role", text], emails: ["Email", text], phones: ["Phone", text], addresses: ["Postal address", text], urls: ["Web address", text], notes: ["Note", text], tags: ["Tags", text], birthday: ["Birthday", when], gender: ["Gender", text], createdAt: ["Created", when], updatedAt: ["Changed", when] } },
  { app: "proxion", at: /proxion\/friends\/.*\.json$/, kind: "People and contacts", how: "json", note: "A signed yes or no to being friends", source: PROXION + "friendio.js#L174",
    fields: { peer: ["WebID", text], actor: ["Asked by", text], updated: ["Changed", when], offer: ["Request", text], decision: ["Answer", text], proof: ["Signature", text] } },

  { app: "todopod", at: /todopod\/data\/\{file\}$/, kind: "Tasks", how: "locked", fields: {}, source: "https://github.com/anusii/solidui/blob/acf555da0e8555f0716f5c09d395abe6ac80d034/lib/src/services/solid_backup_service.dart#L174" },
  { app: "rolopod", at: /rolopod\/data\/\{file\}$/, kind: "People and contacts", how: "locked", fields: {}, source: "https://github.com/anusii/solidui/blob/acf555da0e8555f0716f5c09d395abe6ac80d034/lib/src/services/solid_backup_service.dart#L174" },

  // --- Notes
  { app: "notepod", at: /notepod\/data\/(note-.*|\{file\})$/, kind: "Notes", how: "locked", note: "Turtle with terms of its own, inside an encrypted file", source: "https://github.com/anusii/notepod/blob/a64d11d87dc8ace9ca4d9060e9a5c7b1cdd1cc9a/lib/constants/turtle_structures.dart#L83",
    fields: { noteTitle: ["Name or title", text], noteContent: ["Text", text], createdDateTime: ["Created", text], modifiedDateTime: ["Changed", text] } },

  // --- Chats
  { app: "synara-ai", at: /ai_chat\.captured\/.*\.json$/, kind: "Messages and chats", how: "json", note: "One AI chat per file", source: SYNARA,
    fields: { "payload.messages": ["Text", text], occurredAt: ["Created", when], "payload.title": ["Name or title", text], "source.site": ["Website", text] } },
  { app: "proxion", at: /rooms\/\{room\}\/(room|voice)\.json$|rooms\/\{room\}\/members\.jsonld$|rooms\/\{room\}\/messages\/(\{message\}|index)\.json$|dm-inbox\/\{message\}$/, kind: "Messages and chats", how: "json", note: "Rooms, their members, and copies of messages", source: PROXION + "podroomio.js#L819" },

  // --- Pages, highlights
  { app: "synara-ai", at: /(memory\.saved|page\.visit)\/.*\.json$/, kind: "Bookmarks and saved pages", how: "json", note: "One day per file", source: SYNARA,
    fields: { "payload.title": ["Name or title", text], "payload.url": ["Web address", text], "payload.note": ["Text", text], occurredAt: ["Created", when], "payload.keywords": ["Tags", text] } },
  { app: "synara-ai", at: /highlight\.created\/.*\.json$/, kind: "Comments and highlights", how: "json", note: "One day per file", source: SYNARA,
    fields: { "payload.selectedText": ["Text", text], "payload.pageTitle": ["Title of the page", text], "payload.pageUrl": ["About", text], occurredAt: ["Created", when] } },

  // --- Health. Only Leptum’s is in a request file with its class.
  { app: "securedialog", at: /secureDiaLog\/survey\/\{time\}$/, kind: "Health", how: "locked", note: "Names and values are both encrypted", source: "https://github.com/kimishidairessha/secureDiaLog/blob/d1305cbf98b20f2be5d1a604bb256c4be62f6451/lib/constants/app.dart#L95",
    fields: { weight: ["Weight", text], heartRate: ["Heart rate", text], systolic: ["Blood pressure, upper", text], diastolic: ["Blood pressure, lower", text], fasting: ["Blood sugar", text], postprandial: ["Blood sugar after a meal", text], strengthCheck: ["Loss of strength", text], obTime: ["Day", text], latitude: ["Latitude", text], longitude: ["Longitude", text], device: ["Device", text] } },

  // --- Notes from one app’s user to another’s, in the same app
  ...["billipod", "notepod", "rolopod", "todopod"].map((app): Known => ({ app, at: /notifications\/\{person\}\.json$/, kind: "Notifications", how: "locked", note: "All messages to one person, in one encrypted file", source: SOLIDPOD + "models/pod_notification.dart#L137",
    fields: { title: ["Name or title", text], content: ["Text", text], senderWebId: ["From", text], recipientWebId: ["To", text], timestamp: ["Created", num], priority: ["Priority", num], readStatus: ["Read", "boolean"] } })),
  { app: "proxion", at: /(friend|join)-inbox\/\{\w+\}$/, kind: "Invitations and requests", how: "json", note: "Asking to be friends or to join a room, and the answers", source: PROXION + "podio.js#L237" },
  { app: "proxion", at: /join-requests\/\{request\}\.jsonld$/, kind: "Invitations and requests", how: "json", note: "What this person asked for (px:PendingJoin)", source: PROXION + "podio.js#L400" },
  { app: "solid-share", at: /inbox\/\{message\}$|^\{(personPod|ownerPod)\}inbox\/$/, kind: "Invitations and requests", how: "rdf", source: SHARE + "notifications/implementation/InboxNotifier.kt#L177" },

  // --- Keys. The “invite” of NotePod is a key for later messages, not an invitation to answer.
  { app: "notepod", at: /notifications\/invite-from-/, kind: "Encryption keys", how: "locked", source: SOLIDPOD + "utils/notification_pair_key_manager.dart#L99" },
  ...["billipod", "notepod", "rolopod", "todopod"].map((app): Known => ({ app, at: /encryption\/notification-\{person\}\.json$/, kind: "Encryption keys", how: "locked", source: SOLIDPOD + "utils/notification_pair_key_manager.dart#L89" })),
  { app: "proxion", at: /keys\/(\{number\}|0|current)\.json$|identity\/signer\.json$|\/state-\{key\}\.enc$/, kind: "Encryption keys", how: "json", source: PROXION + "room-e2e-keys.js#L3" },

  // --- Files
  { app: "pod-drive", at: /^\{pod\}\.trash\/|^\{pod\}vault\/com\.privatedatapod\.poddrive\/(\{id\}|\.manifest)$|drive\/\{folder\}\/\{newName\}$|drive\/\{newFolder\}\/\{file\}$/, kind: "Files of any kind", how: "file", source: "Recording of the journey, pod-drive.jsonl" },
  { app: "solid-filemanager", at: /\{target\}\/\{file\}$|\{folder\}\/(\{newName\}|\{name\}\.zip)$/, kind: "Files of any kind", how: "file", source: "Recording of the journey, solid-filemanager.jsonl" },
  { app: "odi-solid-file-manager", at: /\{destination\}\/\{file\}$/, kind: "Files of any kind", how: "file", source: "Recording of the journey, odi-solid-file-manager.jsonl" },
  { app: "podbay-airlock", at: /\{newContainer\}\/\{newName\}$/, kind: "Files of any kind", how: "file", source: "Recording of the journey, podbay-airlock.jsonl" },
  { app: "podsta", at: /podsta\/covers\/\{cover\}$/, kind: "Photos and pictures", how: "file", source: "https://github.com/TeebooTed/Podsta/blob/8f1d6260b3f1b2b29b2c7213c92faf7fa90654bf/src/lib/vocab.js#L52" },

  // --- Prism
  { app: "prism", at: /prism\/contacts\.ttl$/, kind: "People and contacts", how: "rdf", note: "Whom you follow", source: PRISM + "#L842" },
  { app: "prism", at: /prism\/shared-with\/\{person\}\.ttl$/, kind: "What is shared with you", how: "rdf", note: "One file per person, which they read to find your posts for them", source: PRISM + "#L1055" },
  { app: "prism", at: /prism\/audiences\.ttl$/, own: "Audiences", how: "rdf", note: "Groups of readers, each with a folder for posts", source: PRISM + "#L1248" },

  // --- Solid App Gallery
  { app: "solid-app-gallery", at: /solid-gallery\/screens\/(\{app\}\/)?\{picture\}$/, kind: "Photos and pictures", how: "file", source: GALLERY + "solid-data.ts#L533" },
  { app: "solid-app-gallery", at: /solid-gallery\/screens\/\{app\}\/tags\.json$/, kind: "Photos and pictures", how: "json", note: "What each picture shows, until it is published", source: GALLERY + "solid-data.ts#L570",
    fields: { "(address of the picture)": ["Tags", text] } },
  { app: "solid-app-gallery", at: /solid-gallery\/screens\/\{app\}\/order\.json$/, kind: "Photos and pictures", how: "json", note: "File names in the order you chose", source: GALLERY + "solid-data.ts#L622",
    fields: { "(list)": ["File names", text] } },
  { app: "solid-app-gallery", at: /solid-gallery\/bookmarks\.json$/, kind: "Bookmarks and saved pages", how: "json", note: "The apps you saved", source: GALLERY + "solid-data.ts#L495",
    fields: { bookmarks: ["Saved apps", link], modified: ["Changed", when] } },
  { app: "solid-app-gallery", at: /inbox\/(\{message\})?$|solid-gallery\/dismissed\/(\{message\})?$/, kind: "Notifications", how: "rdf", source: GALLERY + "solid-data.ts#L307",
    words: { "https://www.w3.org/ns/activitystreams#target": "App or picture" } },
  { app: "solid-app-gallery", at: /solid-gallery\/inbox-seen\.json$/, kind: "Notifications", how: "json", note: "Which messages you have opened", source: GALLERY + "activity.ts#L257",
    fields: { seen: ["Read", link], modified: ["Changed", when] } },

  // --- Only one app has these, and their request has no class
  { app: "podsta", at: /podsta\/posts\/\{post\}\.ttl$/, own: "Posts", how: "rdf", note: "The app writes no class", source: "https://github.com/TeebooTed/Podsta/blob/8f1d6260b3f1b2b29b2c7213c92faf7fa90654bf/src/lib/posts.js#L247" },
  { app: "podsta", at: /podsta\/(public|contacts)-index\.ttl$/, own: "List of posts for others", how: "rdf", source: "https://github.com/TeebooTed/Podsta/blob/8f1d6260b3f1b2b29b2c7213c92faf7fa90654bf/src/lib/vocab.js#L63" },
  { app: "podsta", at: /podsta\/packs\/(starter|\{pack\})\.ttl$/, own: "Starter pack", how: "rdf", note: "Addresses of people to follow", source: "https://github.com/TeebooTed/Podsta/blob/8f1d6260b3f1b2b29b2c7213c92faf7fa90654bf/src/lib/pack.js#L46" },
  { app: "keypod", at: /keypod\/data\/key-value\.ttl$/, own: "Names and secret values", how: "locked", note: "All pairs are in one encrypted file", source: "https://github.com/anusii/keypod/blob/be5f31f609fd776662072dfaede5d09c37a1db92/lib/home.dart#L100" },
  { app: "securedialog", at: /secureDiaLog\/common$/, own: "Day of the last survey", how: "rdf", source: "https://github.com/kimishidairessha/secureDiaLog/blob/d1305cbf98b20f2be5d1a604bb256c4be62f6451/lib/service/home_page_service.dart#L450" },
  { app: "proxion", at: /proxion\/presence\.json$/, own: "Online or not", how: "json", source: PROXION + "podio.js#L594", fields: { status: ["Status", text], heartbeat: ["Changed", num] } },
  { app: "proxion", at: /call-inbox\/\{signal\}$/, own: "Call signals", how: "json", source: PROXION + "podio.js#L237" },
  { app: "leptum", at: /projects\/\{project\}$/, own: "Project", how: "rdf", source: LEPTUM + "containers.ts#L57" },
  { app: "leptum", at: /contexts\/\{context\}$/, own: "Contexts", how: "rdf", source: LEPTUM + "entityBackend.ts#L11" },
  { app: "leptum", at: /notes\/\{note\}\.audio$/, own: "Voice recordings", how: "file", source: LEPTUM + "quickNoteBackend.ts#L22" },
  { app: "solid-share", at: /tickets\/\{ticket\}\/(artifact\.\{ending\}|\{image\}\.png)$/, own: "Pass files and their pictures", how: "file", source: SHARE + "datamodule/tickets/implementation/SolidTicketsDataModuleHelper.kt#L137" },
  { app: "podos-browser", at: /^\{pod\}\{folder\}\/\{newThing\}$/, own: "New thing", how: "rdf", note: "You choose what it is; the app writes a name and that class", source: "https://github.com/pod-os/PodOS/blob/04a3e5347c9a6f74642fda7913b4c3884980a131/core/src/Store.ts#L257" },
  { app: "penny", at: /clientid\.jsonld$/, own: "App description", how: "rdf", note: "Tells a sign-in page who an app is", source: "https://gitlab.com/VincentTunru/Penny" },
];

/** What was checked by reading the code of both apps: who can read whose data. `{slug}` stands for the app’s name. */
export type Checked = { kind: string; reader: string; of: string; answer: "yes" | "partly" | "no"; text: string; sources: string[] };
export const CHECKED: Checked[] = [
  { kind: "Tasks", reader: "leptum", of: "solidfocus", answer: "no", text: "{leptum} knows {solidfocus}’s fields, and title, description and status match. But its public code looks for a task at the address of the file, and {solidfocus} stores it inside the file, at #it. So {leptum} doesn’t find it yet.", sources: [LEPTUM + "taskShape.ts#L31", LEPTUM + "resourceCache.ts#L76", FOCUS + "Task.schema.ts"] },
  { kind: "Tasks", reader: "solidfocus", of: "leptum", answer: "partly", text: "{solidfocus} can read {leptum}’s tasks, but shows finished ones as open: it looks for the day a task was done, and {leptum} stores that day under a name of its own.", sources: [FOCUS + "Task.ts#L6", LEPTUM + "transform.ts#L97"] },
  { kind: "Tasks", reader: "solidfocus", of: "0data-hello", answer: "partly", text: "{solidfocus} can read {0data-hello}’s tasks: it takes the description as the title. Finished ones look open, because {0data-hello} doesn’t store the day.", sources: [FOCUS + "Task.schema.ts#L44", HELLO] },
  { kind: "Tasks", reader: "leptum", of: "0data-hello", answer: "no", text: "{leptum} skips {0data-hello}’s tasks: the class is the same, but they have no title, only a description.", sources: [LEPTUM + "taskShape.ts#L38", HELLO] },
  { kind: "Messages and chats", reader: "proxion", of: "tired-bike", answer: "yes", text: "{proxion} can read {tired-bike}’s messages when you give it the chat’s address: text, time and sender are stored the same way.", sources: [PROXION + "longchat.js#L534", TIRED + "shapes/longChat.shex"] },
  { kind: "Messages and chats", reader: "tired-bike", of: "proxion", answer: "no", text: "{tired-bike} skips {proxion}’s chats: the messages match, but it needs the list of people in the chat, and {proxion} doesn’t write one.", sources: [TIRED + "hooks/data/useReadMessages.ts#L29", PROXION + "longchat.js"] },
  { kind: "Notes", reader: "leptum", of: "booklice", answer: "no", text: "{leptum} doesn’t find {booklice}’s bookmarks, although both are notes with the same field for the text: {leptum} looks at the address of the file, and {booklice} stores a bookmark inside the file, at # and a number.", sources: [LEPTUM + "noteShape.ts#L11", BOOKLICE + "#L382"] },
  { kind: "Notes", reader: "leptum", of: "prism", answer: "no", text: "{leptum} doesn’t find {prism}’s posts, although text and date are stored the same way: {leptum} looks at the address of the file, and {prism} stores a post inside the file, at #post.", sources: [LEPTUM + "noteShape.ts#L11", PRISM + "#L688"] },
  { kind: "Notes", reader: "prism", of: "leptum", answer: "partly", text: "{prism} could show {leptum}’s notes, with text and date. But it looks for them in the public type index, and {leptum} lists its folder in the private one.", sources: [PRISM + "#L488", PRISM + "#L142", LEPTUM + "typeIndex.ts#L5"] },
  { kind: "Notes", reader: "prism", of: "booklice", answer: "partly", text: "{prism} could show the text of {booklice}’s bookmarks, but without title, web address and date, which {booklice} stores as text. It also wouldn’t find them: {booklice} doesn’t use the type index.", sources: [PRISM + "#L488", BOOKLICE + "#L382"] },
  { kind: "Notes", reader: "booklice", of: "leptum", answer: "partly", text: "{booklice} can read the text of {leptum}’s notes, but they have no title there.", sources: [BOOKLICE + "#L329", LEPTUM + "noteShape.ts#L10"] },
  { kind: "People and contacts", reader: "leptum", of: "solid-share", answer: "yes", text: "{leptum} can read {solid-share}’s address books: it finds them in the type index and takes each person’s name from the list of people.", sources: [LEPTUM + "addressBooks.ts#L62", SHARE + "datamodule/contacts/implementation/AddressBookEngine.kt#L136"] },
  { kind: "Invitations and requests", reader: "solid-share", of: "pod-drive", answer: "yes", text: "{solid-share} can read {pod-drive}’s messages about shared files: who, what and for whom are stored the same way.", sources: [SHARE + "notifications/implementation/InboxReader.kt#L128", POD_DRIVE] },
  { kind: "Invitations and requests", reader: "pod-drive", of: "solid-share", answer: "partly", text: "{pod-drive} lists {solid-share}’s messages too, but takes every one for a new share, even “no longer shared”: it doesn’t look at the kind of message.", sources: [POD_DRIVE, SHARE + "notifications/implementation/InboxNotifier.kt#L215"] },
  { kind: "Invitations and requests", reader: "pod-drive", of: "prism", answer: "no", text: "{pod-drive} takes {prism}’s follow requests for shared files, because both messages say who and what in the same fields.", sources: [POD_DRIVE, PRISM + "#L903"] },
  { kind: "Events and appointments", reader: "leptum", of: "podcal", answer: "no", text: "{leptum} can’t read {podcal}’s appointments, although title, start and end have the same names: {podcal} writes http://schema.org, {leptum} https://schema.org, and {podcal} leaves out the class.", sources: [LEPTUM + "eventShape.ts#L13", PODCAL + "#L178"] },
  { kind: "Comments and highlights", reader: "leptum", of: "solid-app-gallery", answer: "no", text: "{leptum} and {solid-app-gallery} can’t show each other’s comments, although both are Web Annotations that name what they are about in the same field. As content, {solid-app-gallery} stores the text of a comment, {leptum} only a link to the person or project you mentioned.", sources: [LEPTUM + "mentionShape.ts#L9", GALLERY + "solid-data.ts#L240"] },
  { kind: "Comments and highlights", reader: "podsta", of: "solid-app-gallery", answer: "no", text: "{podsta} and {solid-app-gallery} can’t read each other’s comments: both store text, author, date and what it is about, but {podsta} uses schema.org and a class of its own, {solid-app-gallery} Web Annotation.", sources: [PODSTA + "comments.js#L107", GALLERY + "solid-data.ts#L254"] },
  { kind: "Comments and highlights", reader: "solid-app-gallery", of: "synara-ai", answer: "no", text: "{solid-app-gallery} can’t read {synara-ai}’s highlights: they are JSON in a format of its own, with the text you marked on a web page, not a comment on it.", sources: [GALLERY + "solid-data.ts#L254"] },
  { kind: "Photos and pictures", reader: "leptum", of: "solid-app-gallery", answer: "no", text: "{leptum} and {solid-app-gallery} can’t read each other’s picture descriptions, although address, format, width and height have the same schema.org names: {solid-app-gallery} writes http://schema.org, {leptum} https://schema.org. {leptum} also skips pictures that don’t belong to one of its events.", sources: [LEPTUM + "namespaces.ts#L6", LEPTUM + "imageShape.ts#L11", GALLERY + "solid-data.ts#L990"] },
];

/** Classes only one app has, where the name of the class says too little. Together they are one kind. */
export const NAMED: { app: string; is: RegExp; own: string; note: string }[] = [
  { app: "solid-app-gallery", is: /^http:\/\/example\.org#Software$|skos\/core#Concept$/, own: "Entries in the app catalog", note: "One per app, and the names of the categories. Apps that people hand in are stored the same way" },
];

/** Classes whose address opened no page when checked on 29 December 2026: no answer, or “not found”. */
export const NO_PAGE = /^https?:\/\/((pack-me-up|podsta|solid-resume-builder|happy-track)\.app\/vocab|proxion\.dev\/vocab|mpeters\.dev\/ns|pod\.example|(bill|todo)\w*\.solidcommunity\.au\/ont|schema\.org\/CompleteAction$)/;
