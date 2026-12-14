// SkillSwap — peer learning demo
const STORAGE_KEY = "skillswap_project_v1";
const THEME_KEY = "skillswap_theme_v1";
const AUTH_KEY = "skillswap_auth_v1";
const REGISTERED_KEY = "skillswap_has_registered_v1";
const LOCAL_ACCOUNTS_KEY = "skillswap_local_accounts_v1";
const IS_LOCAL_DEMO = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const API_BASE = (window.SKILLSWAP_API_BASE || (IS_LOCAL_DEMO ? (localStorage.getItem("skillswap_api_base") || "http://localhost:4000/api") : `${window.location.origin}/api`)).replace(/\/$/, "");
const coreMembers = ["Aarav Sharma", "Meera Patel", "Kabir Singh", "Ananya Gupta", "Adarsh Singh"];
const demoFirstNames = ["Ishita","Rohan","Nisha","Vivaan","Kavya","Arjun","Diya","Reyansh","Aditi","Karan","Saanvi","Dev","Myra","Ishaan","Tara","Ayaan","Kiara","Neil","Mira"];
const demoLastNames = ["Sharma","Verma","Patel","Gupta","Singh"];
const members = [...coreMembers,...demoFirstNames.flatMap(first=>demoLastNames.map(last=>`${first} ${last}`))];
const categories = ["Programming", "Design", "Languages", "Academics", "Creative", "Productivity"];
const pageNames = { dashboard: "Dashboard", marketplace: "Marketplace", discover: "Find a match", community: "Community", profile: "Profile", sessions: "My sessions", calendar: "Calendar", mentor: "Mentor desk", leaderboard: "Leaderboard", "ai-help":"AI Study Buddy", wallet: "Wallet", notifications: "Notifications" };
const futureTime = hours => new Date(Date.now() + hours * 3600000).toISOString();

function createInitialData() {
  const samples = [
    ["Python Basics","Aarav Sharma","Programming","Beginner",60,3,4.9], ["UI Design","Meera Patel","Design","Intermediate",60,4,4.8],
    ["Spoken English","Kabir Singh","Languages","Beginner",30,2,4.7], ["Java Basics","Ananya Gupta","Programming","Beginner",60,3,4.6],
    ["Canva Design","Meera Patel","Design","Beginner",30,2,4.8], ["Maths","Aarav Sharma","Academics","Advanced",60,5,4.9],
    ["Guitar","Kabir Singh","Creative","Beginner",30,2,4.5], ["Excel","Ananya Gupta","Productivity","Intermediate",60,3,4.7],
    ["French","Meera Patel","Languages","Intermediate",30,3,4.6], ["HTML CSS","Aarav Sharma","Programming","Beginner",60,3,4.9],
    ["Presentation Skills","Kabir Singh","Productivity","Intermediate",30,2,4.4], ["Digital Art","Ananya Gupta","Creative","Advanced",60,4,4.8],
    ["Java","Ananya Gupta","Programming","Beginner",60,3,4.7], ["C++","Aarav Sharma","Programming","Intermediate",60,4,4.8],
    ["C#","Kabir Singh","Programming","Beginner",60,3,4.6], ["C Programming","Meera Patel","Programming","Beginner",60,2,4.5],
    ["DSA in Java","Aarav Sharma","Programming","Intermediate",60,4,4.9], ["DSA in Python","Ananya Gupta","Programming","Intermediate",60,4,4.8],
    ["JavaScript","Meera Patel","Programming","Beginner",60,3,4.8]
  ];
  return {
    current: "Adarsh Singh",
    members: members.map(name => ({ name, balance: 10, ledger: [{ type: "Starting Balance", amount: 10, detail: "Welcome credits", date: new Date().toISOString() }] })),
    offers: samples.map((item, index) => ({ id: "O" + (index + 1), title: item[0], mentor: item[1], category: item[2], level: item[3], duration: item[4], cost: item[5], rating: item[6], ratingCount: 4, ratingTotal: item[6] * 4, ratings: [], slots: [0,1,2].map(n => ({ id: `${index}-${n}`, time: futureTime(24 + index * 2 + n * 3), bookingId: null })) })),
    bookings: [], exchanges: [], bookmarks: [], posts: [], notificationsReadAt: null, profiles: {}, aiChats: {}
  };
}

function normalizeState(saved) {
  const fresh = createInitialData();
  if (!saved || !Array.isArray(saved.members) || !Array.isArray(saved.offers) || !Array.isArray(saved.bookings)) return fresh;
  saved.members.forEach(person => {
    if (!Array.isArray(person.ledger)) person.ledger = [];
    if (!Number.isFinite(person.balance)) person.balance = 10;
  });
  saved.profiles ||= {};
  saved.aiChats ||= {};
  saved.exchanges ||= [];
  if(!Array.isArray(saved.bookmarks))saved.bookmarks=[];
  if(!Array.isArray(saved.posts))saved.posts=[];
  members.forEach(name => {
    if (!saved.members.some(person => person.name === name)) saved.members.push({ name, balance: 10, ledger: [{ type: "Starting Balance", amount: 10, detail: "Welcome credits", date: new Date().toISOString() }] });
  });
  saved.offers.forEach(offer => {
    offer.slots ||= [];
    offer.ratings ||= [];
    offer.ratingCount ??= offer.ratings.length || 0;
    offer.ratingTotal ??= offer.rating * offer.ratingCount || 0;
    offer.slots.forEach(slot => { slot.bookingId ??= null; });
  });
  fresh.offers.forEach(offer => {
    if (!saved.offers.some(existing => existing.title === offer.title && existing.mentor === offer.mentor)) {
      let id = offer.id;
      if (saved.offers.some(existing => existing.id === id)) id = "O" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      saved.offers.push({ ...offer, id, slots: offer.slots.map((slot, index) => ({ ...slot, id: `${id}-${index + 1}` })) });
    }
  });
  if (!saved.members.some(person => person.name === saved.current || person.id === saved.current)) saved.current = "Adarsh Singh";
  saved.notificationsReadAt ??= null;
  return saved;
}

let state;
try { state = normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY))); }
catch { state = createInitialData(); }
let authSession = null;
try { authSession = JSON.parse(localStorage.getItem(AUTH_KEY)) || null; } catch { authSession = null; }
let authUser = authSession?.user || null;
let cropImage = null, cropUrl = null, cropZoom = 1, cropX = 0, cropY = 0, cropDrag = null;
let savedOnly = false, walletPage = 0, calendarMonth = new Date(new Date().getFullYear(),new Date().getMonth(),1);

function saveData() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); renderAll(); }
function currentMember() { return state.members.find(person => person.name === state.current || person.id === state.current); }
function currentIdentity() { return currentMember()?.name || state.current; }
function profileKey() { return authUser ? `user:${authUser.id}` : currentIdentity(); }
function currentProfile() {
  const key = profileKey(); state.profiles[key] ||= {};
  const profile = state.profiles[key];
  if (authUser) {
    profile.fullName ||= authUser.full_name;
    profile.bio ??= authUser.bio || "";
    profile.interests ??= (authUser.interests || []).join(", ");
    profile.photo ||= authUser.avatar_data || "";
  }
  return profile;
}
async function apiRequest(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}), ...(options.headers || {}) };
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || body.message || `Request failed (${response.status}).`);
  return body;
}
function isNetworkError(error) { return error instanceof TypeError || /failed to fetch|networkerror|fetch failed/i.test(error?.message || ""); }
function readLocalAccounts() { try { const accounts=JSON.parse(localStorage.getItem(LOCAL_ACCOUNTS_KEY)||"[]");return Array.isArray(accounts)?accounts:[]; } catch { return []; } }
async function hashLocalPassword(password,salt) {
  if(!globalThis.crypto?.subtle) throw new Error("Browser secure mode zaroori hai. VS Code Live Server se page kholo.");
  const encoder=new TextEncoder(),key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:Uint8Array.from(atob(salt),char=>char.charCodeAt(0)),iterations:210000,hash:"SHA-256"},key,256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
function setLocalSession(user) {
  useAccountUser(user,null);authSession.localOnly=true;localStorage.setItem(AUTH_KEY,JSON.stringify(authSession));
  const person=currentMember();if(person&&!person.ledger.length)person.ledger.push({type:"Starting Balance",amount:10,detail:"Welcome credits",date:new Date().toISOString()});
  localStorage.setItem(REGISTERED_KEY,"true");refreshMemberSelector();saveData();
}
async function registerLocalAccount(data) {
  const email=String(data.email||"").trim().toLowerCase(),fullName=String(data.fullName||"").trim(),birth=new Date(`${data.dateOfBirth}T00:00:00`);
  if(!email||!fullName||isNaN(birth)||birth>=new Date())throw new Error("Valid details enter karein.");
  let age=new Date().getFullYear()-birth.getFullYear();if(new Date().getMonth()<birth.getMonth()||(new Date().getMonth()===birth.getMonth()&&new Date().getDate()<birth.getDate()))age--;
  if(age<13)throw new Error("Account banane ke liye abhi 13 saal ya usse zyada umar honi chahiye.");
  if(age<18&&data.userGroup!=="junior")throw new Error("13–17 saal ke account ke liye Junior community chunein.");
  if(age>=18&&!["campus","pro"].includes(data.userGroup))throw new Error("18+ account ke liye Campus ya Pro community chunein.");
  const accounts=readLocalAccounts();if(accounts.some(item=>item.email===email))throw new Error("Is email ka local account pehle se hai. Login karein.");
  const salt=crypto.getRandomValues(new Uint8Array(16)),saltText=btoa(String.fromCharCode(...salt)),passwordHash=await hashLocalPassword(data.password,saltText);
  accounts.push({id:`local-${crypto.randomUUID()}`,email,full_name:fullName,passwordHash,salt:saltText,user_group:data.userGroup,status:"active",local_junior:age<18,balance:10,created_at:new Date().toISOString()});
  localStorage.setItem(LOCAL_ACCOUNTS_KEY,JSON.stringify(accounts));
}
async function loginLocalAccount(data) {
  const email=String(data.email||"").trim().toLowerCase(),account=readLocalAccounts().find(item=>item.email===email);
  if(!account)return false;
  const hash=await hashLocalPassword(data.password,account.salt);
  if(hash!==account.passwordHash)throw new Error("Email ya password sahi nahi hai.");
  const {passwordHash,salt,...user}=account;setLocalSession(user);return true;
}
function useAccountUser(user, token = authSession?.token) {
  authUser = user;
  const sessionUser={...user};delete sessionUser.avatar_data;
  authSession = { token, user: sessionUser };
  localStorage.setItem(AUTH_KEY, JSON.stringify(authSession));
  const key = `user:${user.id}`;
  let person = state.members.find(member => member.id === key);
  if (!person) { person = { id:key, name:user.full_name, balance:user.balance ?? 10, ledger:[] }; state.members.push(person); }
  else { person.name=user.full_name; if (Number.isFinite(user.balance)) person.balance=user.balance; }
  state.current = key;
  const profile = currentProfile();
  if (!profile.pendingSync) {
    profile.fullName=user.full_name; profile.bio=user.bio||""; profile.interests=(user.interests||[]).join(", "); profile.photo=user.avatar_data||profile.photo||"";
  }
  refreshMemberSelector();
}
function escapeHTML(value) { return String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[ch]); }
function showMessage(message) {
  const box = document.getElementById("message"); box.textContent = message; box.style.display = "block";
  clearTimeout(window.messageTimer); window.messageTimer = setTimeout(() => { box.style.display = "none"; }, 3000);
}

const memberSelector = document.getElementById("memberSelect");
function refreshMemberSelector() {
  memberSelector.innerHTML = state.members.map(person => `<option value="${escapeHTML(person.id || person.name)}">${escapeHTML(person.name)}</option>`).join("");
  memberSelector.value = state.current;
  memberSelector.classList.toggle("hidden", Boolean(authUser));
  document.getElementById("authButton").textContent = authUser ? "Log out" : "Login / Register";
  document.getElementById("authButton").onclick = authUser ? logoutAccount : openAuth;
}
refreshMemberSelector();
memberSelector.addEventListener("change", function() { state.current = this.value; saveData(); showMessage("Switched to " + currentIdentity()); });

function showPage(pageName) {
  if (!document.getElementById(pageName)) return;
  if(!authUser){openAuth();return;}
  document.querySelectorAll(".page").forEach(page => page.classList.toggle("hidden", page.id !== pageName));
  document.querySelectorAll(".nav-link").forEach(button => button.classList.toggle("active", button.dataset.page === pageName));
  document.getElementById("currentPageName").textContent = pageNames[pageName] || pageName;
  renderAll(); window.scrollTo({ top: 0, behavior: "smooth" });
  if(authUser&&pageName==="marketplace")syncRemoteOffers();
  if(authUser&&["mentor","notifications","sessions","calendar","wallet"].includes(pageName))syncRemoteData();
}

function addTransaction(name, type, amount, detail) {
  const person = state.members.find(member => member.name === name); if (!person) return;
  person.balance += amount; person.ledger.unshift({ type, amount, detail, date: new Date().toISOString() });
}

function offerCard(offer) {
  const available = offer.slots.filter(slot => !slot.bookingId && new Date(slot.time) > new Date()).length;
  const button = offer.mentor === currentIdentity() ? "Your offer" : offer.remoteId&&offer.syncStatus!=="active"?'<span class="muted">Pending review</span>':available ? `<button onclick="bookSession('${escapeHTML(offer.id)}')">Book session</button>` : "<span class=\"muted\">Fully booked</span>";
  const exchange=offer.acceptsExchange&&offer.mentor!==currentIdentity()&&(!offer.remoteId||offer.syncStatus==="active")?`<button class="exchange-button" onclick="requestSkillExchange('${escapeHTML(offer.id)}')">⇄ Propose skill swap</button>`:"";
  const art={Programming:"⌘",Design:"✦",Languages:"文",Academics:"∑",Creative:"✎",Productivity:"▦"}[offer.category]||"✧",artClass=String(offer.category||"").toLowerCase().replace(/[^a-z0-9-]/g,"");
  const saved=state.bookmarks.includes(offer.id);
  return `<article class="offer-card course-card"><div class="course-art ${artClass}"><span class="course-art-icon">${art}</span><span class="course-art-label">${escapeHTML(offer.category)}</span><span class="course-badge">Peer taught</span><button class="bookmark-button${saved?" saved":""}" onclick="toggleBookmark('${escapeHTML(offer.id)}')" aria-label="${saved?"Remove saved skill":"Save skill"}" title="${saved?"Remove saved skill":"Save skill"}">${saved?"★":"☆"}</button></div><div class="course-content"><div class="course-card-tags"><span class="offer-tag">${escapeHTML(offer.category)}</span>${offer.acceptsExchange?'<span class="exchange-tag">⇄ Swap welcome</span>':''}</div><h3>${escapeHTML(offer.title)}</h3><div class="course-mentor"><span class="course-mentor-avatar">${escapeHTML(String(offer.mentor||"?").split(/\s+/).map(part=>part[0]).slice(0,2).join(""))}</span><span>${escapeHTML(offer.mentor)}</span><strong>★ ${Number(offer.rating || 0).toFixed(1)}</strong></div><div class="offer-meta"><span>${escapeHTML(offer.level)}</span><span>${offer.duration} min</span><span>${available} slots</span></div>${offer.acceptsExchange&&offer.exchangeWants?.length?`<p class="exchange-wants">Would like: ${escapeHTML(offer.exchangeWants.join(", "))}</p>`:""}<div class="offer-bottom"><strong>◈ ${offer.cost} credits</strong>${button}</div>${exchange}</div></article>`;
}

function toggleBookmark(id) { state.bookmarks=state.bookmarks.includes(id)?state.bookmarks.filter(item=>item!==id):[...state.bookmarks,id];saveData(); }
function toggleSavedOnly() { savedOnly=!savedOnly;const button=document.getElementById("savedOnlyButton");button?.classList.toggle("active",savedOnly);button&&(button.textContent=savedOnly?"★ Showing saved":"☆ Saved skills");renderOffers(); }

function renderOffers() {
  const search = (document.getElementById("search")?.value || "").trim().toLowerCase();
  const category = document.getElementById("category")?.value || "";
  const topic = (document.getElementById("topic")?.value || "").toLowerCase();
  const level = document.getElementById("level")?.value || "";
  const availability=Number(document.getElementById("availability")?.value||0);
  const sort = document.getElementById("sort")?.value || "rating";
  let offers = state.offers.filter(offer => (offer.title + " " + offer.mentor).toLowerCase().includes(search) && (!topic || offer.title.toLowerCase().includes(topic)) && (!category || offer.category === category) && (!level || offer.level === level) && (!savedOnly||state.bookmarks.includes(offer.id)) && (!availability||offer.slots.some(slot=>!slot.bookingId&&new Date(slot.time)>new Date()&&new Date(slot.time)<=new Date(Date.now()+availability*3600000))));
  offers.sort((a,b) => sort === "cost" ? a.cost - b.cost : b.rating - a.rating);
  const container = document.getElementById("offerList");
  const count=document.getElementById("catalogCount");if(count)count.textContent=`${offers.length} ${offers.length===1?"course":"courses"} available`;
  if (container) container.innerHTML = offers.length ? offers.map(offerCard).join("") : '<div class="empty">No skills match those filters. Try another search.</div>';
  const popular = document.getElementById("popularOffers");
  if (popular) popular.innerHTML = [...state.offers].sort((a,b) => b.rating-a.rating).map(offerCard).join("");
}

function bookSession(offerId) {
  const offer = state.offers.find(item => item.id === offerId); const person = currentMember(); if (!offer || !person) return;
  if(offer.remoteId)return bookRemoteSession(offer);
  if (offer.mentor === person.name) return showMessage("You cannot book your own offer.");
  if (person.balance < offer.cost) return showMessage("Not enough credits!");
  const active = state.bookings.filter(booking => booking.learner === person.name && booking.status === "Booked");
  if (active.length >= 3) return showMessage("Maximum 3 active bookings allowed.");
  const available = offer.slots.filter(slot => !slot.bookingId && new Date(slot.time) > new Date());
  if (!available.length) return showMessage("No available slots.");
  const choice = prompt("Choose a slot number:\n" + available.map((slot,index) => `${index+1}. ${new Date(slot.time).toLocaleString()}`).join("\n"));
  if (choice === null) return;
  const index = Number(choice)-1; if (!Number.isInteger(index) || index < 0 || index >= available.length) return showMessage("Invalid slot selection.");
  const slot = available[index];
  const overlaps = active.some(booking => { const start = new Date(booking.time).getTime(), end = start + booking.duration * 60000, next = new Date(slot.time).getTime(); return start < next + offer.duration * 60000 && next < end; });
  if (overlaps) return showMessage("You already have a session at this time.");
  const id = "SS-" + Date.now().toString(36).toUpperCase();
  state.bookings.push({ id, offerId: offer.id, title: offer.title, learner: person.name, mentor: offer.mentor, time: slot.time, duration: offer.duration, cost: offer.cost, status: "Booked", rated: false });
  slot.bookingId = id; addTransaction(person.name, "Booking", -offer.cost, `${offer.title} | ${id}`); saveData(); showMessage("Booking confirmed. See you there!");
}

async function bookRemoteSession(offer){
  if(offer.mentor===currentIdentity())return showMessage("You cannot book your own offer.");
  try{
    const {slots}=await apiRequest(`/slots?offerId=${encodeURIComponent(offer.remoteId)}`);const available=slots||[];if(!available.length)return showMessage("No available slots.");
    const choice=prompt("Choose a slot number:\n"+available.map((slot,index)=>`${index+1}. ${new Date(slot.start_time).toLocaleString()}`).join("\n"));if(choice===null)return;
    const index=Number(choice)-1;if(!Number.isInteger(index)||index<0||index>=available.length)return showMessage("Invalid slot selection.");
    const result=await apiRequest("/bookings",{method:"POST",headers:{"Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({slotId:available[index].id})});
    const booked=offer.slots.find(item=>item.id===available[index].id);if(booked)booked.bookingId=result.booking.id;await syncRemoteData();await syncRemoteOffers();showMessage(`Session booked. ID: ${result.booking.public_code}`);
  }catch(error){showMessage(error.message);}
}

function bookingCard(booking, mentorView = false) {
  const statusClass = booking.status === "Cancelled" ? " cancelled" : "";
  const actions = mentorView
    ? booking.status === "Booked" ? `<button onclick="completeSession('${escapeHTML(booking.id)}')" ${new Date(booking.time)>new Date()?"disabled":""}>Complete session</button>` : ""
    : booking.status === "Booked" ? `<button onclick="cancelSession('${escapeHTML(booking.id)}')">Cancel</button>` : booking.status === "Completed" && !booking.rated ? `<select id="rating-${escapeHTML(booking.id)}"><option value="">Rate session</option><option value="1">1 star</option><option value="2">2 stars</option><option value="3">3 stars</option><option value="4">4 stars</option><option value="5">5 stars</option></select><button onclick="rateSession('${escapeHTML(booking.id)}')">Submit rating</button>` : booking.rated ? `<span class="muted">Your rating: ${booking.rating} ⭐</span>` : "";
  const other = mentorView ? booking.learner : booking.mentor;
  return `<div class="session-card"><div><h3>${escapeHTML(booking.title)}</h3><p>${mentorView ? "Learner" : "Mentor"}: ${escapeHTML(other)} · ${escapeHTML(booking.id)}</p><p>${new Date(booking.time).toLocaleString()} · ${booking.duration} minutes · ${booking.cost} credits</p><span class="status${statusClass}">${escapeHTML(booking.status)}</span></div><div class="session-actions">${actions}</div></div>`;
}

function renderSessions() {
  const list = state.bookings.filter(booking => booking.learner === currentIdentity()).sort((a,b) => new Date(a.time)-new Date(b.time));
  const box = document.getElementById("sessionList"); if (box) box.innerHTML = list.length ? list.map(booking => bookingCard(booking)).join("") : '<div class="empty">No sessions yet. Explore the marketplace to book your first one.</div>';
  const hosted = state.bookings.filter(booking => booking.mentor === currentIdentity()).sort((a,b) => new Date(a.time)-new Date(b.time));
  const mentorBox = document.getElementById("mentorBookings"); if (mentorBox) mentorBox.innerHTML = hosted.length ? hosted.map(booking => bookingCard(booking,true)).join("") : '<div class="empty">Bookings for your offers will appear here.</div>';
  renderExchangeRequests();
}

function renderExchangeRequests(){
  const box=document.getElementById("exchangeRequests");if(!box)return;const identity=currentIdentity(),requests=state.exchanges.filter(item=>item.requesterName===identity||item.recipientName===identity).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
  if(!requests.length){box.innerHTML='<div class="empty">Exchange requests for your skills will appear here.</div>';return;}
  box.innerHTML=requests.map(item=>{const incoming=item.recipientName===identity,status=String(item.status).toLowerCase(),controls=status==="pending"?(incoming?`<button onclick="updateSkillExchange('${escapeHTML(item.id)}','accepted')">Accept</button><button class="decline-button" onclick="updateSkillExchange('${escapeHTML(item.id)}','declined')">Decline</button>`:`<button class="decline-button" onclick="updateSkillExchange('${escapeHTML(item.id)}','cancelled')">Cancel request</button>`):"";return `<div class="session-card exchange-request-card"><div><h3>${incoming?"Exchange request":"Your exchange request"}</h3><p>${incoming?`${escapeHTML(item.requesterName)} offers ${escapeHTML(item.offeredTitle)}`:`You offered ${escapeHTML(item.offeredTitle)}`} for ${escapeHTML(item.targetTitle)}</p><span class="status ${status==="declined"||status==="cancelled"?"cancelled":""}">${escapeHTML(status)}</span></div><div class="session-actions">${controls}</div></div>`;}).join("");
}

async function requestSkillExchange(targetId){
  if(!authUser){openAuth();return;}
  const target=state.offers.find(offer=>offer.id===targetId);if(!target?.acceptsExchange)return showMessage("This skill is not open to exchange.");
  if(!target.remoteId)return showMessage("Skill exchanges are available on approved shared offers; this is a demo skill.");
  const own=state.offers.filter(offer=>offer.mentor===currentIdentity()&&offer.id!==target.id&&offer.remoteId&&offer.syncStatus==="active");
  if(!own.length)return showMessage("Add a skill and wait for its approval before proposing a swap.");
  const choice=prompt("Choose one of your skills to offer:\n"+own.map((offer,index)=>`${index+1}. ${offer.title} (${offer.category})`).join("\n"));if(choice===null)return;
  const index=Number(choice)-1;if(!Number.isInteger(index)||index<0||index>=own.length)return showMessage("Invalid skill selection.");const offered=own[index],message=prompt("Add a short note for the mentor (optional):")||"";
  try{await apiRequest("/exchanges",{method:"POST",body:JSON.stringify({targetOfferId:target.remoteId,offeredOfferId:offered.remoteId,message})});await syncRemoteData();showMessage("Skill exchange request sent.");}
  catch(error){showMessage(error.message);}
}
async function updateSkillExchange(id,status){
  const item=state.exchanges.find(request=>request.id===id);if(!item)return;
  if(item.remoteId){try{await apiRequest(`/exchanges/${item.remoteId}`,{method:"PATCH",body:JSON.stringify({status})});await syncRemoteData();showMessage(`Exchange request ${status}.`);}catch(error){showMessage(error.message);}return;}
  if(status==="accepted"&&item.recipientName!==currentIdentity())return showMessage("Only the skill owner can accept this request.");
  if(status==="declined"&&item.recipientName!==currentIdentity())return showMessage("Only the skill owner can decline this request.");
  if(status==="cancelled"&&item.requesterName!==currentIdentity())return showMessage("Only the requester can cancel this request.");
  item.status=status;saveData();showMessage(`Exchange request ${status}.`);
}

async function cancelSession(id) {
  const booking = state.bookings.find(item => item.id === id); if (!booking || booking.status !== "Booked") return showMessage("This session cannot be cancelled.");
  if(booking.remoteId){try{const result=await apiRequest(`/bookings/${booking.remoteId}/cancel`,{method:"POST",body:"{}"});await syncRemoteData();return showMessage(`${result.booking.refund} credits refunded.`);}catch(error){return showMessage(error.message);}}
  const hoursLeft = (new Date(booking.time)-new Date())/3600000, refund = hoursLeft >= 2 ? booking.cost : Math.floor(booking.cost/2); booking.status = "Cancelled";
  const offer = state.offers.find(item => item.id === booking.offerId), slot = offer?.slots.find(item => item.bookingId === id); if (slot) slot.bookingId = null;
  addTransaction(booking.learner,"Refund",refund,`${booking.title} | ${id}`); saveData(); showMessage(`${refund} credits refunded.`);
}
async function completeSession(id) {
  const booking = state.bookings.find(item => item.id === id); if (!booking || booking.status !== "Booked") return showMessage("Session cannot be completed.");
  if(booking.remoteId){try{await apiRequest(`/bookings/${booking.remoteId}/complete`,{method:"POST",body:"{}"});await syncRemoteData();return showMessage("Session completed and credits transferred.");}catch(error){return showMessage(error.message);}}
  if (new Date(booking.time)>new Date()) return showMessage("This session has not started yet.");
  booking.status = "Completed"; addTransaction(booking.mentor,"Earning",booking.cost,`${booking.title} | ${id}`); saveData(); showMessage(`You earned ${booking.cost} credits!`);
}
async function rateSession(id) {
  const booking = state.bookings.find(item => item.id === id); if (!booking || booking.status !== "Completed" || booking.rated) return showMessage("Rating is not available.");
  const score = Number(document.getElementById("rating-"+id)?.value); if (!Number.isInteger(score)||score<1||score>5) return showMessage("Please select a rating.");
  if(booking.remoteId){try{await apiRequest("/reviews",{method:"POST",body:JSON.stringify({bookingId:booking.remoteId,rating:score,comment:""})});booking.rated=true;booking.rating=score;await syncRemoteData();return showMessage("Thanks for sharing your feedback!");}catch(error){return showMessage(error.message);}}
  const offer = state.offers.find(item => item.id===booking.offerId); if (offer) { offer.ratingTotal += score; offer.ratingCount++; offer.rating = Number((offer.ratingTotal/offer.ratingCount).toFixed(1)); offer.ratings.push(score); }
  booking.rated = true; booking.rating = score; saveData(); showMessage("Thanks for sharing your feedback!");
}

document.getElementById("offerForm").addEventListener("submit", async function(event) {
  event.preventDefault(); const form = new FormData(this), title = String(form.get("title")).trim(), category = form.get("category"), level = form.get("level"), duration = Number(form.get("duration")), cost = Number(form.get("cost")), slotDate = new Date(form.get("slot"));
  if(!authUser){openAuth();return showMessage("Create an account or log in before publishing a skill.");}
  if (!title || !categories.includes(category)) return showMessage("Please enter valid offer details.");
  if (!Number.isInteger(cost)||cost<1||cost>5) return showMessage("Credit cost must be between 1 and 5.");
  if (![30,60].includes(duration)) return showMessage("Choose a valid session duration.");
  if (!form.get("slot")||isNaN(slotDate)||slotDate<=new Date()) return showMessage("Choose a future time slot.");
  const acceptsExchange=form.get("acceptsExchange")==="on",exchangeWants=String(form.get("exchangeWants")||"").split(",").map(item=>item.trim()).filter(Boolean).slice(0,8);
  const id = "O"+Date.now(),offer={ id,title,mentor:currentIdentity(),category,level,duration,cost,acceptsExchange,exchangeWants,rating:0,ratingCount:0,ratingTotal:0,ratings:[],syncStatus:"syncing",slots:[{id:id+"-1",time:slotDate.toISOString(),bookingId:null}] };
  state.offers.push(offer);this.reset();saveData();
  try{
    const result=await apiRequest("/skills",{method:"POST",body:JSON.stringify({title,description:"",category,level,durationMinutes:duration,creditCost:cost,acceptsExchange,exchangeWants,firstSlotStartTime:slotDate.toISOString()})});
    offer.remoteId=result.offer.id;offer.syncStatus=result.offer.status;saveData();showMessage("Skill added to your list and submitted for review.");
  }catch(error){offer.syncStatus="local_only";saveData();showMessage(`Skill added on this device. Account sync failed: ${error.message}`);}
});

function renderWallet() {
  const person = currentMember(); document.getElementById("balance").textContent = `${person.balance} Credits`;
  const ledger=document.getElementById("ledger"),type=document.getElementById("ledgerType")?.value||"",query=(document.getElementById("ledgerSearch")?.value||"").trim().toLowerCase();let balance=0;
  const rows=[...person.ledger].slice().reverse().map((item,index)=>{balance+=Number(item.amount)||0;return {...item,balanceAfter:balance,reference:`TX-${new Date(item.date).getTime().toString(36).toUpperCase()}-${index+1}`};}).reverse().filter(item=>(!type||item.type===type)&&(`${item.type} ${item.detail} ${item.date}`.toLowerCase().includes(query)));
  const pageSize=8,pages=Math.max(1,Math.ceil(rows.length/pageSize));walletPage=Math.min(walletPage,pages-1);const shown=rows.slice(walletPage*pageSize,(walletPage+1)*pageSize);
  ledger.innerHTML=shown.length?`<div class="ledger-table-wrap"><table class="ledger-table"><thead><tr><th>Date</th><th>Reason</th><th>Status</th><th>Change</th><th>Closing balance</th><th>Reference</th></tr></thead><tbody>${shown.map(item=>`<tr><td>${new Date(item.date).toLocaleDateString("en-GB")}</td><td>${escapeHTML(item.detail||item.type)}</td><td><span class="ledger-status">✓ Recorded</span></td><td class="${item.amount>=0?"positive":"negative"}">${item.amount>0?"+":""}${item.amount}</td><td>${item.balanceAfter}</td><td>${item.reference}</td></tr>`).join("")}</tbody></table></div>`:'<div class="empty">No transactions match this filter.</div>';
  const label=document.getElementById("ledgerPageLabel");if(label)label.textContent=`${rows.length?walletPage*pageSize+1:0}–${Math.min((walletPage+1)*pageSize,rows.length)} of ${rows.length}`;
}
function changeLedgerPage(offset){walletPage=Math.max(0,walletPage+offset);renderWallet();}

function activityFor(person) {
  const completed = state.bookings.filter(booking => booking.status === "Completed" && (booking.learner === person.name || booking.mentor === person.name)).length;
  const taught = state.bookings.filter(booking => booking.status === "Completed" && booking.mentor === person.name).length;
  const shared = state.offers.filter(offer => offer.mentor === person.name).length;
  return { completed, taught, shared, points: completed * 10 + shared * 5 };
}
function rankedMembers() { return [...state.members].map(person => ({person,...activityFor(person)})).sort((a,b) => b.points-a.points || b.person.balance-a.person.balance || a.person.name.localeCompare(b.person.name)); }
function renderProfile() {
  const person = currentMember(), profile=currentProfile(), displayName=profile.fullName||person.name, activity = activityFor(person), initial = escapeHTML(displayName.trim().charAt(0).toUpperCase());
  document.getElementById("topName").textContent = displayName; document.getElementById("topSubline").textContent = authSession?.localOnly&&authUser?.local_junior ? "Junior · local" : authSession?.localOnly ? "Local account" : authUser ? "Account profile" : "Demo profile";
  document.getElementById("profileLogoutButton").classList.toggle("hidden",!authUser);
  const topAvatar=document.getElementById("topAvatar"), photo=document.getElementById("profilePhoto"), profileAvatar=document.getElementById("profileAvatar");
  topAvatar.textContent=profile.photo?"":initial;topAvatar.style.backgroundImage=profile.photo?`url("${profile.photo}")`:"";topAvatar.style.backgroundSize="cover";topAvatar.style.backgroundPosition="center";topAvatar.style.color=profile.photo?"transparent":"";
  profileAvatar.textContent=profile.photo?"":initial;profileAvatar.classList.toggle("hidden",Boolean(profile.photo));photo.src=profile.photo||"";photo.classList.toggle("hidden",!profile.photo);
  document.getElementById("profileName").textContent = displayName; document.getElementById("profileBalance").textContent = person.balance; document.getElementById("profileSessions").textContent = activity.completed; document.getElementById("profileOffers").textContent = activity.shared;
  document.getElementById("editProfileName").value=profile.fullName||person.name;document.getElementById("editProfileBio").value=profile.bio||"";document.getElementById("editProfileInterests").value=profile.interests||"";
  const own = state.offers.filter(offer => offer.mentor===person.name); document.getElementById("profileOffersList").innerHTML = own.length ? own.map(offer => `<div class="session-card"><div><h3>${escapeHTML(offer.title)}</h3><p>${escapeHTML(offer.category)} · ${escapeHTML(offer.level)} · ${offer.duration} minutes${offer.acceptsExchange?" · open to skill exchange":""}${offer.syncStatus?` · ${escapeHTML(offer.syncStatus.replaceAll("_"," "))}`:""}</p></div><strong class="muted">${offer.cost} credits</strong></div>`).join("") : '<div class="empty">Share your first skill from the Mentor desk.</div>';
  const ranking = rankedMembers().findIndex(row => row.person.name === person.name)+1; document.getElementById("dashRank").textContent = `#${ranking}`;
}
function renderDashboard() {
  const person = currentMember(), firstName = person.name.split(" ")[0]; document.getElementById("welcomeName").textContent = firstName;
  const prototypeNotice=document.getElementById("prototypeNotice");prototypeNotice.classList.toggle("hidden",!authUser);if(authUser)prototypeNotice.textContent=authSession?.localOnly&&authUser.local_junior?"Junior local demo account: this profile and activity stay on this device. Shared junior accounts require the API and guardian review.":authSession?.localOnly?"Local demo account: your profile and activity stay in this browser. Shared accounts, bookings, and credits need the SkillSwap API.":"Your account, published offers, and shared bookings use the API. Built-in sample offers and 100 sample member names are demo data on this device.";
  document.getElementById("todayLabel").textContent = new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}).toUpperCase();
  const upcoming = state.bookings.filter(booking => (booking.learner===person.name || booking.mentor===person.name) && booking.status==="Booked" && new Date(booking.time)>new Date()).sort((a,b)=>new Date(a.time)-new Date(b.time));
  document.getElementById("dashBalance").textContent = person.balance; document.getElementById("dashUpcoming").textContent = upcoming.length; document.getElementById("dashSkills").textContent = state.offers.length;
  document.getElementById("dashSessions").innerHTML = upcoming.length ? upcoming.slice(0,3).map(booking=>bookingCard(booking,booking.mentor===person.name)).join("") : '<div class="empty">Your next learning session will show up here.</div>';
  renderLearningCurve(person);
}
function renderLearningCurve(person){const done=state.bookings.filter(item=>item.status==="Completed"&&(item.learner===person.name||item.mentor===person.name));const months=[];for(let i=5;i>=0;i--){const date=new Date();date.setDate(1);date.setMonth(date.getMonth()-i);months.push({year:date.getFullYear(),month:date.getMonth(),label:date.toLocaleDateString(undefined,{month:"short"}),count:0});}done.forEach(item=>{const date=new Date(item.time),month=months.find(value=>value.year===date.getFullYear()&&value.month===date.getMonth());if(month)month.count++;});const max=Math.max(1,...months.map(item=>item.count));document.getElementById("progressTotal").textContent=`${done.length} sessions completed`;document.getElementById("learningChart").innerHTML=months.map(item=>`<div class="learning-month"><div class="learning-bar-track"><span style="height:${Math.max(5,item.count/max*100)}%" title="${item.count} completed sessions"></span></div><strong>${item.count}</strong><small>${item.label}</small></div>`).join("");}
function renderLeaderboard() {
  const ranking=rankedMembers(), container=document.getElementById("leaderboardContent");
  container.innerHTML=ranking.map((row,index)=>`<div class="leader-row"><span class="rank-number">${index+1}</span><div class="leader-person"><span class="avatar">${escapeHTML(row.person.name.charAt(0))}</span><div><strong>${escapeHTML(row.person.name)}${row.person.id===state.current||row.person.name===currentIdentity()?" · You":""}</strong><small>${row.shared} skills shared · ${row.taught} sessions taught</small></div></div><div class="leader-metric"><strong>${row.completed}</strong> sessions</div><div class="leader-metric"><strong>${row.points}</strong> points</div></div>`).join("");
}
function renderCalendar() {
  const identity=currentIdentity(),list=state.bookings.filter(booking=>(booking.learner===identity||booking.mentor===identity)&&booking.status!=="Cancelled").sort((a,b)=>new Date(a.time)-new Date(b.time)), box=document.getElementById("calendarContent");
  const grid=document.getElementById("calendarMonthGrid"),monthLabel=document.getElementById("calendarMonthLabel");if(monthLabel)monthLabel.textContent=calendarMonth.toLocaleDateString(undefined,{month:"long",year:"numeric"});
  if(grid){const first=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth(),1),days=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,0).getDate(),offset=(first.getDay()+6)%7,head=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];grid.innerHTML=head.map(day=>`<span class="month-weekday">${day}</span>`).join("")+Array.from({length:offset},()=>'<span class="month-day empty-day"></span>').join("")+Array.from({length:days},(_,index)=>{const day=index+1,has=list.some(item=>{const date=new Date(item.time);return date.getFullYear()===calendarMonth.getFullYear()&&date.getMonth()===calendarMonth.getMonth()&&date.getDate()===day;});const today=new Date();return `<span class="month-day${has?" has-session":""}${day===today.getDate()&&calendarMonth.getMonth()===today.getMonth()&&calendarMonth.getFullYear()===today.getFullYear()?" today":""}">${day}${has?'<i></i>':""}</span>`;}).join("");}
  if(!list.length){box.innerHTML='<div class="empty">Your booked sessions will appear here.</div>';return;}
  const groups=new Map(); list.forEach(booking=>{const key=new Date(booking.time).toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"});if(!groups.has(key))groups.set(key,[]);groups.get(key).push(booking);});
  box.innerHTML=[...groups].map(([day,items])=>`<div class="calendar-day"><h3>${day}</h3>${items.map(booking=>`<div class="calendar-item"><span class="calendar-time">${new Date(booking.time).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"})}</span><div><strong>${escapeHTML(booking.title)}</strong><p>${booking.mentor===identity?"Teaching":"Learning with"} ${escapeHTML(booking.mentor===identity?booking.learner:booking.mentor)} · ${booking.duration} min · ${booking.status}</p></div></div>`).join("")}</div>`).join("");
}
function shiftCalendarMonth(offset){calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+offset,1);renderCalendar();}
function renderMatches(){const box=document.getElementById("matchList");if(!box)return;const query=(document.getElementById("matchSearch")?.value||"").trim().toLowerCase(),category=document.getElementById("matchCategory")?.value||"",identity=currentIdentity(),ownSkills=state.offers.filter(item=>item.mentor===identity).map(item=>item.title.toLowerCase()),profile=currentProfile(),interests=String(profile.interests||"").split(",").map(item=>item.trim().toLowerCase()).filter(Boolean),people=[...new Set(state.offers.map(item=>item.mentor))].filter(name=>name!==identity).map(name=>{const offers=state.offers.filter(item=>item.mentor===name&&(!category||item.category===category)),person=state.members.find(item=>item.name===name),theirProfile=state.profiles[`user:${person?.id}`]||state.profiles[name]||{},wanted=[...(Array.isArray(theirProfile.interests)?theirProfile.interests:String(theirProfile.interests||"").split(",")),...offers.flatMap(item=>item.exchangeWants||[])].map(item=>item.trim().toLowerCase()).filter(Boolean),shared=[...new Set([...interests,...ownSkills].filter(skill=>wanted.some(item=>item.includes(skill)||skill.includes(item))))];return{name,offers,profile:theirProfile,score:shared.length,shared};}).filter(item=>item.offers.length&&(`${item.name} ${item.offers.map(offer=>offer.title).join(" ")}`).toLowerCase().includes(query)).sort((a,b)=>b.score-a.score||b.offers.length-a.offers.length);box.innerHTML=people.length?people.map(item=>`<article class="match-card"><div class="match-card-head"><span class="match-avatar">${escapeHTML((item.profile.fullName||item.name).split(/\s+/).map(part=>part[0]).slice(0,2).join(""))}</span><div><h2>${escapeHTML(item.profile.fullName||item.name)}</h2><small>${item.score?`Skill fit · ${item.score} shared interests`:`${item.offers.length} skill ${item.offers.length===1?"offer":"offers"}`}</small></div><span class="match-fit">${item.score?"✦ Match":"Peer"}</span></div><p class="match-bio">${escapeHTML(item.profile.bio||"Ready to share knowledge and learn from the community.")}</p><p class="eyebrow">CAN TEACH</p><div class="match-tags">${item.offers.map(offer=>`<span>${escapeHTML(offer.title)}</span>`).join("")}</div>${item.offers.some(offer=>offer.exchangeWants?.length)?`<p class="eyebrow wants-label">WANTS TO LEARN</p><div class="match-tags wants-tags">${[...new Set(item.offers.flatMap(offer=>offer.exchangeWants||[]))].map(skill=>`<span>${escapeHTML(skill)}</span>`).join("")}</div>`:""}<div class="match-card-actions"><button class="secondary-button" onclick="showMentorSkills('${escapeHTML(item.name)}')">View skills</button>${item.offers.some(offer=>offer.acceptsExchange)?`<button class="primary-button" onclick="showMentorSkills('${escapeHTML(item.name)}')">See swap offers →</button>`:""}</div></article>`).join(""):'<div class="empty">No matching profiles yet. Try another search or publish a skill.</div>';}
function showMentorSkills(name){showPage("marketplace");const search=document.getElementById("search");if(search){search.value=name;renderOffers();}}
function renderCommunity(){const box=document.getElementById("communityFeed");if(!box)return;const posts=[...state.posts].sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));box.innerHTML=posts.length?posts.map(post=>`<article class="community-post"><div class="community-post-head"><span class="course-mentor-avatar">${escapeHTML(post.author.charAt(0))}</span><div><strong>${escapeHTML(post.author)}</strong><small>Study invite · ${new Date(post.createdAt).toLocaleString()}</small></div></div><h3>${escapeHTML(post.title)}</h3><p>${escapeHTML(post.description)}</p><div class="community-event-time">◷ ${new Date(post.startTime).toLocaleString()} · ${escapeHTML(post.tags||"Study together")}</div><button class="secondary-button interest-button" onclick="togglePostInterest('${escapeHTML(post.id)}')">${post.interested?.includes(currentIdentity())?"✓ Interested":"＋ I’m interested"} · ${post.interested?.length||0}</button></article>`).join(""):'<div class="empty">No invites yet. Create a study circle to get started.</div>';}
function togglePostInterest(id){const post=state.posts.find(item=>item.id===id);if(!post)return;post.interested||=[];post.interested=post.interested.includes(currentIdentity())?post.interested.filter(name=>name!==currentIdentity()):[...post.interested,currentIdentity()];saveData();}
document.getElementById("communityPostForm").addEventListener("submit",function(event){event.preventDefault();if(!authUser){openAuth();return;}const data=new FormData(this),startTime=new Date(data.get("startTime"));if(isNaN(startTime)||startTime<=new Date())return showMessage("Choose a future start time.");state.posts.push({id:`post-${crypto.randomUUID()}`,author:currentIdentity(),title:String(data.get("title")).trim(),description:String(data.get("description")).trim(),startTime:startTime.toISOString(),tags:String(data.get("tags")||"").trim(),createdAt:new Date().toISOString(),interested:[]});this.reset();saveData();showMessage("Study invite saved on this device.");});
function notifications() {
  const person=currentMember(), events=[];
  person.ledger.filter(item=>item.type!=="Starting Balance").forEach(item=>events.push({date:item.date,title:item.type==="Booking"?"Session booked":item.type==="Refund"?"Credits refunded":"Credits earned",detail:item.detail,icon:item.type==="Earning"?"✦":"◈"}));
  state.bookings.filter(booking=>(booking.learner===person.name||booking.mentor===person.name)&&["Completed","Cancelled"].includes(booking.status)).forEach(booking=>events.push({date:booking.time,title:booking.status==="Completed"?"Session completed":"Booking cancelled",detail:booking.title,icon:booking.status==="Completed"?"✓":"↶"}));
  return events.sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,20);
}
function renderNotifications() {
  const events=notifications(), readAt=state.notificationsReadAt?new Date(state.notificationsReadAt):new Date(0), box=document.getElementById("notificationList");
  document.getElementById("notificationDot").classList.toggle("hidden",!events.some(event=>new Date(event.date)>readAt));
  box.innerHTML=events.length?events.map(event=>`<article class="notification-card${new Date(event.date)>readAt?" unread":""}"><span class="notification-icon">${event.icon}</span><div><strong>${escapeHTML(event.title)}</strong><p>${escapeHTML(event.detail)}</p><small>${new Date(event.date).toLocaleString()}</small></div></article>`).join(""):'<div class="empty">You’re all caught up. New activity will appear here.</div>';
}
function markNotificationsRead() { state.notificationsReadAt=new Date().toISOString(); saveData(); showMessage("Notifications marked as read."); }
function exportCSV() {
  const person=currentMember(), rows=[["Date","Member","Type","Detail","Amount","Balance after"]]; let balance=0;
  [...person.ledger].reverse().forEach(item=>{balance+=Number(item.amount)||0;rows.push([item.date,person.name,item.type,item.detail,item.amount,balance]);});
  const csv=rows.map(row=>row.map(value=>`"${String(value??"").replace(/"/g,'""')}"`).join(",")).join("\r\n"), blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8;"}), url=URL.createObjectURL(blob), link=document.createElement("a");
  link.href=url;link.download=`skillswap-${person.name.toLowerCase().replace(/\s+/g,"-")}-transactions.csv`;document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);showMessage("Transactions exported as CSV.");
}
function currentAiChat(){const key=profileKey();state.aiChats ||= {};state.aiChats[key] ||= [];return state.aiChats[key];}
function renderAiChat(){
  const messages=document.getElementById("aiChatMessages"),chat=currentAiChat();messages.replaceChildren();
  if(!chat.length){const empty=document.createElement("div");empty.className="ai-chat-empty";empty.textContent="Ask a question to get started. You can ask in English or Hindi.";messages.appendChild(empty);}
  chat.forEach(item=>{const bubble=document.createElement("div");bubble.className=`ai-message ${item.role}`;bubble.textContent=item.content;messages.appendChild(bubble);});
  messages.scrollTop=messages.scrollHeight;
  const latest=[...chat].reverse().find(item=>item.role==="assistant");const answer=document.getElementById("aiSideAnswer");answer.textContent=latest?.content||"";answer.classList.toggle("hidden",!latest);
}
async function syncRemoteOffers(){
  if(!authUser||authSession?.localOnly)return;
  try{
    const {offers}=await apiRequest("/skills?limit=50&sort=newest");
    for(const item of offers||[]){
      const slots=item.slots||[];
      const mapped={id:`remote-${item.id}`,remoteId:item.id,title:item.title,mentor:item.mentor_name,category:item.category,level:item.level,duration:item.duration_minutes,cost:item.credit_cost,acceptsExchange:Boolean(item.accepts_exchange),exchangeWants:item.exchange_wants||[],rating:Number(item.rating||0),ratingCount:item.review_count||0,ratingTotal:Number(item.rating||0)*(item.review_count||0),ratings:[],syncStatus:"active",slots:(slots||[]).map(slot=>({id:slot.id,time:slot.start_time,bookingId:null,remote:true}))};
      const existing=state.offers.find(offer=>offer.remoteId===item.id);if(existing)Object.assign(existing,mapped);else state.offers.push(mapped);
    }
    saveData();
  }catch(error){showMessage(`Could not refresh shared skills: ${error.message}`);}
}
async function syncRemoteData(){
  if(!authUser||authSession?.localOnly)return;
  const [bookingResult,ledgerResult,profileResult,exchangeResult]=await Promise.all([apiRequest("/bookings"),apiRequest("/ledger"),apiRequest("/users/me"),apiRequest("/exchanges")]);
  const statusMap={booked:"Booked",completed:"Completed",cancelled:"Cancelled"};
  for(const item of bookingResult.bookings||[]){
    const mapped={id:item.public_code,remoteId:item.id,offerId:`remote-${item.offer_id}`,title:item.title,learner:item.learner_name,mentor:item.mentor_name,time:item.start_time,duration:Math.round((new Date(item.end_time)-new Date(item.start_time))/60000),cost:item.credits_cost,status:statusMap[item.status]||"Booked",rated:item.review_rating!==null&&item.review_rating!==undefined,rating:item.review_rating||null};
    const index=state.bookings.findIndex(booking=>booking.remoteId===item.id);if(index>=0)state.bookings[index]=mapped;else state.bookings.push(mapped);
  }
  state.exchanges=state.exchanges.filter(item=>!item.remoteId);
  for(const item of exchangeResult.exchanges||[])state.exchanges.push({id:item.id,remoteId:item.id,requesterName:item.requester_name,recipientName:item.target_mentor_name,targetTitle:item.target_title,offeredTitle:item.offered_title,message:item.message,status:item.status,createdAt:item.created_at});
  const person=currentMember();if(person){person.balance=profileResult.user.balance;person.ledger=(ledgerResult.entries||[]).map(entry=>({type:({starter:"Starting Balance",booking:"Booking",refund:"Refund",earning:"Earning",adjustment:"Adjustment"})[entry.type]||entry.type,amount:entry.amount,detail:entry.note,date:entry.created_at}));}
  saveData();
}
async function askAiQuestion(rawQuestion,source="chat"){
  const question=String(rawQuestion||"").trim();if(!authUser){openAuth();return;}if(question.length<2||question.length>2000)return showMessage("Question 2 se 2,000 characters ke beech honi chahiye.");
  const chat=currentAiChat(),history=chat.filter(item=>!item.pending).slice(-10).map(item=>({role:item.role,content:item.content}));
  const userTurn={role:"user",content:question},pending={role:"assistant",content:"Thinking through your question…",pending:true};chat.push(userTurn,pending);if(chat.length>100)chat.splice(0,chat.length-100);saveData();
  const button=source==="sidebar"?document.querySelector("#aiSidebarForm button"):document.querySelector("#aiChatForm button");button.disabled=true;
  try{const result=await apiRequest("/ai/ask",{method:"POST",body:JSON.stringify({question,history})});pending.content=result.answer||"I could not create an answer. Try asking in a different way.";delete pending.pending;saveData();}
  catch(error){pending.content=error.message;pending.error=true;delete pending.pending;saveData();}
  finally{button.disabled=false;}
}
document.getElementById("aiSidebarForm").addEventListener("submit",async function(event){event.preventDefault();const input=document.getElementById("aiSidebarInput"),question=input.value;input.value="";await askAiQuestion(question,"sidebar");});
document.getElementById("aiChatForm").addEventListener("submit",async function(event){event.preventDefault();const input=document.getElementById("aiChatInput"),question=input.value;input.value="";await askAiQuestion(question,"chat");});
function renderAll() {
  memberSelector.value=state.current; renderOffers(); renderMatches(); renderCommunity(); renderWallet(); renderSessions(); renderProfile(); renderDashboard(); renderLeaderboard(); renderCalendar(); renderNotifications();renderAiChat();
}

function openAuth(mode) { setAuthMode(mode||(localStorage.getItem(REGISTERED_KEY)?"login":"register")); document.getElementById("authMessage").textContent=""; if(!document.getElementById("authDialog").open)document.getElementById("authDialog").showModal(); }
function closeAuth() { if(!authUser)return;document.getElementById("authDialog").close(); }
function setAuthMode(mode) {
  const login=mode==="login";document.getElementById("loginForm").classList.toggle("hidden",!login);document.getElementById("registerForm").classList.toggle("hidden",login);document.getElementById("loginTab").classList.toggle("active",login);document.getElementById("registerTab").classList.toggle("active",!login);document.getElementById("authTitle").textContent=login?"Sign in to your account":"Create your account";
}
function logoutAccount() {
  authUser=null;authSession=null;localStorage.removeItem(AUTH_KEY);state.current="Adarsh Singh";refreshMemberSelector();saveData();showMessage("You have been logged out.");openAuth("login");
}
async function loadAccount(user, token) {
  useAccountUser(user,token);
  const profile=currentProfile();
  if(profile.pendingSync){
    try{const synced=await apiRequest("/users/me/profile",{method:"PATCH",body:JSON.stringify({fullName:profile.fullName,bio:profile.bio||"",interests:(profile.interests||"").split(",").map(item=>item.trim()).filter(Boolean).slice(0,10),avatarData:profile.photo||null})});profile.pendingSync=false;useAccountUser(synced.user,token);}
    catch{showMessage("Your profile is saved on this device; account sync will retry after reconnecting.");}
  }
  try{await syncRemoteData();}catch{showMessage("Account loaded. Shared sessions and wallet could not refresh right now.");}
  await syncRemoteOffers();
  refreshMemberSelector();saveData();
}

document.getElementById("loginForm").addEventListener("submit",async function(event){
  event.preventDefault();const message=document.getElementById("authMessage"),data=Object.fromEntries(new FormData(this));message.textContent="Signing in…";
  try{if(IS_LOCAL_DEMO&&await loginLocalAccount(data)){closeAuth();showMessage(authUser.local_junior?`Welcome, ${authUser.full_name}. Junior demo data stays on this device.`:`Welcome, ${authUser.full_name}. This device account is active.`);return;}const result=await apiRequest("/auth/login",{method:"POST",body:JSON.stringify(data)});const account=await fetch(`${API_BASE}/users/me`,{headers:{Authorization:`Bearer ${result.accessToken}`}});const response=await account.json();if(!account.ok)throw new Error(response.error||"Could not load your profile.");localStorage.setItem(REGISTERED_KEY,"true");await loadAccount(response.user,result.accessToken);closeAuth();showMessage(`Welcome, ${response.user.full_name}.`);}
  catch(error){message.textContent=`Could not sign in: ${error.message}`;}
});
document.getElementById("registerForm").addEventListener("submit",async function(event){
  event.preventDefault();const message=document.getElementById("authMessage"),data=Object.fromEntries(new FormData(this));message.textContent="Creating your account…";
  try{const result=await apiRequest("/auth/register",{method:"POST",body:JSON.stringify(data)});localStorage.setItem(REGISTERED_KEY,"true");if(result.accessToken){await loadAccount(result.user,result.accessToken);closeAuth();showMessage(`Welcome, ${result.user.full_name}.`);}else{setAuthMode("login");document.querySelector('#loginForm [name="email"]').value=data.email;this.reset();message.textContent=result.message||"Account created. Please log in to continue.";}}
  catch(error){if(isNetworkError(error)&&IS_LOCAL_DEMO){try{await registerLocalAccount(data);setAuthMode("login");document.querySelector('#loginForm [name="email"]').value=data.email;this.reset();message.textContent=data.userGroup==="junior"?"Junior demo account isi browser me bana. Login ke baad ye private/local rahega; shared community access ke liye API server aur guardian review chahiye.":"Server connect nahi hua. Account isi browser par create hua; ab password se login karein.";return;}catch(localError){message.textContent=`Could not create account: ${localError.message}`;return;}}message.textContent=isNetworkError(error)?"Shared account server connect nahi hua. Account create nahi hua; server set up hone ke baad dobara try karein.":`Could not create account: ${error.message}`;}
});
document.getElementById("authDialog").addEventListener("cancel",event=>{if(!authUser)event.preventDefault();});

document.getElementById("profileEditForm").addEventListener("submit",async function(event){
  event.preventDefault();const person=currentMember(),previous=currentProfile(),data=new FormData(this),interests=String(data.get("interests")||"").split(",").map(item=>item.trim()).filter(Boolean).slice(0,10);
  const oldName=person.name;
  const updated={...previous,fullName:String(data.get("fullName")).trim(),bio:String(data.get("bio")||"").trim(),interests:interests.join(", "),updatedAt:new Date().toISOString(),pendingSync:Boolean(authUser&&!authSession?.localOnly)};
  state.profiles[profileKey()]=updated;person.name=updated.fullName;if(!person.id){state.current=updated.fullName;state.profiles[state.current]=updated;}
  state.offers.forEach(offer=>{if(offer.mentor===oldName)offer.mentor=updated.fullName;});
  state.bookings.forEach(booking=>{if(booking.learner===oldName)booking.learner=updated.fullName;if(booking.mentor===oldName)booking.mentor=updated.fullName;});
  if(authUser)authUser={...authUser,full_name:updated.fullName,bio:updated.bio,interests};
  refreshMemberSelector();saveData();
  if(authUser&&!authSession?.localOnly){
    try{const result=await apiRequest("/users/me/profile",{method:"PATCH",body:JSON.stringify({fullName:updated.fullName,bio:updated.bio,interests,avatarData:updated.photo||null})});updated.pendingSync=false;useAccountUser(result.user,authSession.token);saveData();showMessage("Profile saved to your account.");}
    catch{showMessage("Profile saved on this device. Account sync is pending.");}
  }else showMessage("Profile saved on this device.");
});

function drawCropPreview(){
  if(!cropImage)return;const stage=document.getElementById("cropStage"),size=stage.clientWidth,base=size/Math.min(cropImage.naturalWidth,cropImage.naturalHeight),scale=base*cropZoom,width=cropImage.naturalWidth*scale,height=cropImage.naturalHeight*scale;
  cropX=Math.min(0,Math.max(size-width,cropX));cropY=Math.min(0,Math.max(size-height,cropY));cropImage.style.width=`${width}px`;cropImage.style.height=`${height}px`;cropImage.style.left=`${cropX}px`;cropImage.style.top=`${cropY}px`;
}
document.getElementById("photoInput").addEventListener("change",function(){
  const file=this.files?.[0];this.value="";if(!file)return;if(!file.type.startsWith("image/"))return showMessage("Choose an image file.");if(file.size>12*1024*1024)return showMessage("Choose an image smaller than 12 MB.");
  if(cropUrl)URL.revokeObjectURL(cropUrl);cropUrl=URL.createObjectURL(file);cropImage=document.getElementById("cropImage");cropImage.onload=()=>{cropZoom=1;document.getElementById("cropZoom").value="1";document.getElementById("cropDialog").showModal();requestAnimationFrame(()=>{const size=cropStage.clientWidth,scale=size/Math.min(cropImage.naturalWidth,cropImage.naturalHeight);cropX=(size-cropImage.naturalWidth*scale)/2;cropY=(size-cropImage.naturalHeight*scale)/2;drawCropPreview();});};cropImage.onerror=()=>showMessage("This image could not be opened.");cropImage.src=cropUrl;
});
document.getElementById("cropZoom").addEventListener("input",function(){cropZoom=Number(this.value);drawCropPreview();});
const cropStage=document.getElementById("cropStage");
cropStage.addEventListener("pointerdown",event=>{if(!cropImage)return;cropDrag={x:event.clientX,y:event.clientY,left:cropX,top:cropY};cropStage.setPointerCapture(event.pointerId);});
cropStage.addEventListener("pointermove",event=>{if(!cropDrag)return;cropX=cropDrag.left+event.clientX-cropDrag.x;cropY=cropDrag.top+event.clientY-cropDrag.y;drawCropPreview();});
cropStage.addEventListener("pointerup",()=>cropDrag=null);cropStage.addEventListener("pointercancel",()=>cropDrag=null);
function cancelPhotoCrop(){document.getElementById("cropDialog").close();if(cropUrl)URL.revokeObjectURL(cropUrl);cropUrl=null;cropImage=null;}
function savePhotoCrop(){
  if(!cropImage)return;const stageSize=cropStage.clientWidth,scale=stageSize/Math.min(cropImage.naturalWidth,cropImage.naturalHeight)*cropZoom,sourceX=-cropX/scale,sourceY=-cropY/scale,sourceSize=stageSize/scale,canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
  const context=canvas.getContext("2d");context.drawImage(cropImage,sourceX,sourceY,sourceSize,sourceSize,0,0,512,512);
  let quality=.86,imageData=canvas.toDataURL("image/jpeg",quality);while(imageData.length>600000&&quality>.5){quality-=.08;imageData=canvas.toDataURL("image/jpeg",quality);}
  const profile=currentProfile();profile.photo=imageData;profile.pendingSync=Boolean(authUser);profile.updatedAt=new Date().toISOString();state.profiles[profileKey()]=profile;saveData();cancelPhotoCrop();
  if(authUser&&!authSession?.localOnly)apiRequest("/users/me/profile",{method:"PATCH",body:JSON.stringify({avatarData:imageData})}).then(result=>{profile.pendingSync=false;useAccountUser(result.user,authSession.token);saveData();showMessage("Profile photo saved to your account.");}).catch(()=>showMessage("Photo saved on this device. Account sync is pending."));
  else showMessage("Profile photo saved on this device.");
}

async function restoreAccount(){
  if(!authSession?.token||!authSession.user)return;
  try{const result=await apiRequest("/users/me");await loadAccount(result.user,authSession.token);}
  catch(error){if(/invalid or expired|not active/i.test(error.message)){authSession=null;authUser=null;localStorage.removeItem(AUTH_KEY);state.current="Adarsh Singh";refreshMemberSelector();saveData();showMessage("Your session ended. Please sign in again.");openAuth("login");}else{refreshMemberSelector();renderAll();}}
}
function updateLiveClock(){const clock=document.getElementById("liveClock"),now=new Date();const time=now.toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true});const longDate=now.toLocaleDateString("hi-IN",{timeZone:"Asia/Kolkata",weekday:"long",day:"numeric",month:"long",year:"numeric"});const dateParts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric"}).format(now);const utcDate=new Date(now.toLocaleString("en-US",{timeZone:"Asia/Kolkata"}));const yearStart=new Date(utcDate.getFullYear(),0,1);const week=Math.ceil((((utcDate-yearStart)/86400000)+yearStart.getDay()+1)/7);clock.innerHTML=`<div class="clock-topline"><span class="clock-live"><i></i> LIVE</span><span>ASIA/KOLKATA　 GMT+05:30</span></div><div class="clock-time">${time.replace(/:/g,'<b>:</b>')}</div><div class="clock-date-row"><strong>${longDate}</strong><span>${dateParts}　· सप्ताह ${String(week).padStart(2,"0")}</span></div>`;clock.title=`${longDate} · ${dateParts}`;}
updateLiveClock();setInterval(updateLiveClock,1000);

const themeToggle=document.getElementById("themeToggle");
function setTheme(dark) { document.body.classList.toggle("dark-mode",dark);themeToggle.textContent=dark?"☀":"☾";themeToggle.setAttribute("aria-label",dark?"Switch to light mode":"Switch to dark mode");localStorage.setItem(THEME_KEY,dark?"dark":"light"); }
themeToggle.addEventListener("click",()=>setTheme(!document.body.classList.contains("dark-mode")));
setTheme(localStorage.getItem(THEME_KEY)==="dark");
if(!authUser)openAuth();
restoreAccount();
renderAll();
