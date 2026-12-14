import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import OpenAI from "openai";
import { z } from "zod";
import { pool, inTransaction } from "./db.js";
import { requireAuth, requireAdmin, signAccessToken } from "./auth.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters.");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");

const app = express();
const aiClient = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: (process.env.WEB_ORIGIN || "http://localhost:5500").split(","), credentials: false }));
app.use(express.json({ limit: "768kb" }));
app.use("/api", rateLimit({ windowMs: 15 * 60_000, limit: 300, standardHeaders: "draft-7", legacyHeaders: false }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false }));
app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && "body" in error) return res.status(400).json({ error: "Invalid JSON body." });
  next(error);
});

const asyncRoute = handler => (req,res,next) => Promise.resolve(handler(req,res,next)).catch(next);
const emailSchema = z.string().trim().email().max(254).transform(value => value.toLowerCase());
const passwordSchema = z.string().min(10).max(72).refine(value => Buffer.byteLength(value, "utf8") <= 72, "Password must use at most 72 UTF-8 bytes.");
const registrationSchema = z.object({
  fullName: z.string().trim().min(2).max(100), email: emailSchema, password: passwordSchema,
  dateOfBirth: z.string().date(), userGroup: z.enum(["junior","campus","pro"])
});
const offerSchema = z.object({ title:z.string().trim().min(3).max(120), description:z.string().trim().max(4000).default(""), category:z.string().trim().min(2).max(60), level:z.enum(["Beginner","Intermediate","Advanced"]), durationMinutes:z.union([z.literal(30),z.literal(60)]), creditCost:z.number().int().min(1).max(5), acceptsExchange:z.boolean().default(false), exchangeWants:z.array(z.string().trim().min(1).max(60)).max(8).default([]), firstSlotStartTime:z.string().datetime() });
const slotSchema = z.object({ startTime:z.string().datetime() });
const idSchema = z.string().uuid();
const fail = (res, status, error) => res.status(status).json({ error });

app.get("/api/health", (req,res) => res.json({ ok:true, service:"skillswap-api" }));

app.post("/api/auth/register", asyncRoute(async (req,res) => {
  const parsed=registrationSchema.safeParse(req.body); if(!parsed.success) return fail(res,400,parsed.error.issues[0].message);
  const input=parsed.data, birth=new Date(`${input.dateOfBirth}T00:00:00Z`), today=new Date();
  let age=today.getUTCFullYear()-birth.getUTCFullYear(); const beforeBirthday=today.getUTCMonth()<birth.getUTCMonth()||(today.getUTCMonth()===birth.getUTCMonth()&&today.getUTCDate()<birth.getUTCDate()); if(beforeBirthday) age--;
  if(birth>today||age<13) return fail(res,400,"This starter currently supports accounts age 13 and older; age eligibility must be reviewed for the launch region.");
  const isMinor=age<18;
  if((isMinor&&input.userGroup!=="junior")||(!isMinor&&input.userGroup==="junior")) return fail(res,400,"Choose the community that matches the account age group.");
  const passwordHash=await bcrypt.hash(input.password,12);
  try {
    const result=await inTransaction(async client=>{
      const user=(await client.query(`INSERT INTO users(full_name,email,password_hash,date_of_birth,user_group,status,guardian_consent_status)
        VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,full_name,email,user_group,role,status,created_at`,
        [input.fullName,input.email,passwordHash,input.dateOfBirth,input.userGroup,isMinor?"pending":"active",isMinor?"pending":"not_required"])).rows[0];
      if(isMinor){
        await client.query("INSERT INTO notifications(user_id,title,message,type) VALUES($1,$2,$3,$4)",[user.id,"Account needs guardian review","Your junior account will stay locked until an authorized guardian and moderator complete the setup.","account_review"]);
        await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5)",[user.id,"junior_account_created","user",user.id,JSON.stringify({guardianContactProvided:true})]);
      }
      return user;
    });
    if(isMinor) return res.status(202).json({ message:"Account received and pending guardian/moderator review. Sign-in is disabled until approved." });
    return res.status(201).json({ user:result, message:"Account created. Please log in to continue." });
  } catch(error) { if(error.code==="23505") return fail(res,409,"An account with that email already exists."); throw error; }
}));

app.post("/api/auth/login", asyncRoute(async(req,res)=>{
  const parsed=z.object({email:emailSchema,password:z.string().min(1).max(72).refine(value => Buffer.byteLength(value, "utf8") <= 72)}).safeParse(req.body); if(!parsed.success)return fail(res,400,"Enter a valid email and password.");
  const {rows}=await pool.query("SELECT id,full_name,email,password_hash,user_group,role,status FROM users WHERE email=$1",[parsed.data.email]); const user=rows[0];
  if(!user||!(await bcrypt.compare(parsed.data.password,user.password_hash)))return fail(res,401,"Email or password is incorrect.");
  if(user.status!=="active")return fail(res,403,"This account is pending review or is inactive.");
  const {password_hash,...safeUser}=user;res.json({user:safeUser,accessToken:signAccessToken(user)});
}));
app.get("/api/users/me",requireAuth,asyncRoute(async(req,res)=>{
  const {rows}=await pool.query(`SELECT u.id,u.full_name,u.email,u.bio,u.interests,u.avatar_data,u.user_group,u.role,u.status,u.created_at,w.balance
    FROM users u JOIN wallets w ON w.user_id=u.id WHERE u.id=$1`,[req.user.id]);res.json({user:rows[0]});
}));
app.patch("/api/users/me/profile",requireAuth,asyncRoute(async(req,res)=>{
  const avatar=z.string().max(700000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/).nullable().optional();
  const parsed=z.object({fullName:z.string().trim().min(2).max(100).optional(),bio:z.string().trim().max(500).optional(),interests:z.array(z.string().trim().min(1).max(40)).max(10).optional(),avatarData:avatar}).refine(data=>Object.keys(data).length>0).safeParse(req.body);
  if(!parsed.success)return fail(res,400,parsed.error.issues[0]?.message||"Invalid profile update.");
  const data=parsed.data;const result=await pool.query(`UPDATE users SET
    full_name=COALESCE($2,full_name), bio=COALESCE($3,bio), interests=COALESCE($4,interests),
    avatar_data=CASE WHEN $5::boolean THEN $6::text ELSE avatar_data END,updated_at=now()
    WHERE id=$1 RETURNING id,full_name,email,bio,interests,avatar_data,user_group,role,status,updated_at`,
    [req.user.id,data.fullName??null,data.bio??null,data.interests??null,Object.hasOwn(data,"avatarData"),data.avatarData??null]);
  res.json({user:result.rows[0]});
}));

app.get("/api/skills",asyncRoute(async(req,res)=>{
  const parsed=z.object({q:z.string().trim().max(100).optional(),category:z.string().max(60).optional(),level:z.enum(["Beginner","Intermediate","Advanced"]).optional(),sort:z.enum(["rating","cost","newest"]).default("rating"),limit:z.coerce.number().int().min(1).max(50).default(24),offset:z.coerce.number().int().min(0).default(0)}).safeParse(req.query);
  if(!parsed.success)return fail(res,400,"Invalid marketplace filters.");const f=parsed.data;
  const order={rating:"rating DESC NULLS LAST, o.created_at DESC",cost:"o.credit_cost ASC, o.created_at DESC",newest:"o.created_at DESC"}[f.sort];
  const {rows}=await pool.query(`SELECT o.id,o.mentor_id,o.title,o.description,o.category,o.level,o.duration_minutes,o.credit_cost,o.accepts_exchange,o.exchange_wants,o.created_at,u.full_name AS mentor_name,
    COALESCE(avg(r.rating),0)::numeric(2,1) AS rating,count(r.id)::int AS review_count,
    COALESCE((SELECT json_agg(json_build_object('id',s.id,'start_time',s.start_time,'end_time',s.end_time) ORDER BY s.start_time) FROM time_slots s WHERE s.offer_id=o.id AND s.status='available' AND s.start_time>now()),'[]'::json) AS slots
    FROM skill_offers o JOIN users u ON u.id=o.mentor_id LEFT JOIN bookings rb ON rb.offer_id=o.id LEFT JOIN reviews r ON r.booking_id=rb.id
    WHERE o.status='active' AND u.status='active' AND ($1::text IS NULL OR o.title ILIKE '%'||$1||'%' OR o.description ILIKE '%'||$1||'%' OR u.full_name ILIKE '%'||$1||'%')
    AND ($2::text IS NULL OR o.category=$2) AND ($3::text IS NULL OR o.level=$3)
    GROUP BY o.id,u.full_name ORDER BY ${order} LIMIT $4 OFFSET $5`,[f.q||null,f.category||null,f.level||null,f.limit,f.offset]);res.json({offers:rows});
}));
app.post("/api/skills",requireAuth,asyncRoute(async(req,res)=>{
  const parsed=offerSchema.safeParse(req.body);if(!parsed.success)return fail(res,400,parsed.error.issues[0].message);
  const i=parsed.data,start=new Date(i.firstSlotStartTime);if(start<=new Date())return fail(res,400,"The first available slot must be in the future.");
  const result=await inTransaction(async client=>{const offer=(await client.query(`INSERT INTO skill_offers(mentor_id,title,description,category,level,duration_minutes,credit_cost,accepts_exchange,exchange_wants,status)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending_moderation') RETURNING *`,[req.user.id,i.title,i.description,i.category,i.level,i.durationMinutes,i.creditCost,i.acceptsExchange,i.exchangeWants])).rows[0];
    const slot=(await client.query("INSERT INTO time_slots(offer_id,start_time,end_time) VALUES($1,$2,$3) RETURNING *",[offer.id,start.toISOString(),new Date(start.getTime()+i.durationMinutes*60000).toISOString()])).rows[0];
    return {offer,slot};});
  res.status(201).json({...result,message:"Offer saved and submitted for moderation. Its slot becomes bookable after approval."});
}));
app.post("/api/skills/:id/slots",requireAuth,asyncRoute(async(req,res)=>{
  const id=idSchema.safeParse(req.params.id),parsed=z.object({slots:z.array(slotSchema).min(1).max(20)}).safeParse(req.body);if(!id.success||!parsed.success)return fail(res,400,"Invalid offer or slots.");
  const created=await inTransaction(async client=>{
    const offer=(await client.query("SELECT id,duration_minutes,status FROM skill_offers WHERE id=$1 AND mentor_id=$2 FOR UPDATE",[id.data,req.user.id])).rows[0];if(!offer)throw Object.assign(new Error("Offer not found."),{status:404});if(offer.status!=="active")throw Object.assign(new Error("Only approved offers can publish slots."),{status:409});
    const out=[];for(const slot of parsed.data.slots){const start=new Date(slot.startTime);if(start<=new Date())throw Object.assign(new Error("All slots must be in the future."),{status:400});const end=new Date(start.getTime()+offer.duration_minutes*60000);out.push((await client.query("INSERT INTO time_slots(offer_id,start_time,end_time) VALUES($1,$2,$3) RETURNING *",[offer.id,start.toISOString(),end.toISOString()])).rows[0]);}return out;
  });res.status(201).json({slots:created});
}));
app.post("/api/exchanges",requireAuth,asyncRoute(async(req,res)=>{
  const parsed=z.object({targetOfferId:idSchema,offeredOfferId:idSchema,message:z.string().trim().max(500).default("")}).safeParse(req.body);if(!parsed.success)return fail(res,400,"Choose the skill you want and one of your own skills to offer.");
  if(parsed.data.targetOfferId===parsed.data.offeredOfferId)return fail(res,400,"Choose two different skills.");
  const created=await inTransaction(async client=>{
    const offers=(await client.query(`SELECT id,mentor_id,title,category,accepts_exchange,exchange_wants,status FROM skill_offers WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE`,[[parsed.data.targetOfferId,parsed.data.offeredOfferId]])).rows;
    const target=offers.find(offer=>offer.id===parsed.data.targetOfferId),offered=offers.find(offer=>offer.id===parsed.data.offeredOfferId);
    if(!target||!offered)throw Object.assign(new Error("One of the selected skills could not be found."),{status:404});
    if(target.status!=="active"||offered.status!=="active")throw Object.assign(new Error("Both skills must be approved before an exchange request."),{status:409});
    if(!target.accepts_exchange)throw Object.assign(new Error("This offer is not accepting skill exchanges."),{status:409});
    if(offered.mentor_id!==req.user.id)throw Object.assign(new Error("You can only offer one of your own approved skills."),{status:403});
    if(target.mentor_id===req.user.id)throw Object.assign(new Error("Choose a different mentor's skill."),{status:400});
    const groups=await client.query("SELECT id,user_group,status FROM users WHERE id=ANY($1::uuid[])",[[req.user.id,target.mentor_id]]);if(groups.rows.length!==2||groups.rows.some(user=>user.status!=="active")||groups.rows[0].user_group!==groups.rows[1].user_group)throw Object.assign(new Error("Skill exchanges are only available within the same active community."),{status:403});
    if(target.exchange_wants?.length&&!target.exchange_wants.some(want=>want.toLowerCase()===offered.title.toLowerCase()||want.toLowerCase()===offered.category.toLowerCase()))throw Object.assign(new Error("The offered skill does not match what this mentor requested."),{status:400});
    const request=(await client.query(`INSERT INTO skill_exchange_requests(requester_id,recipient_id,target_offer_id,offered_offer_id,message)
      VALUES($1,$2,$3,$4,$5) RETURNING *`,[req.user.id,target.mentor_id,target.id,offered.id,parsed.data.message])).rows[0];
    await client.query("INSERT INTO notifications(user_id,title,message,type) VALUES($1,'New skill exchange request',$2,'exchange')",[target.mentor_id,`${offered.title} was offered in exchange for ${target.title}.`]);return request;
  });res.status(201).json({exchange:created});
}));
app.get("/api/exchanges",requireAuth,asyncRoute(async(req,res)=>{
  const {rows}=await pool.query(`SELECT x.*,t.title AS target_title,t.category AS target_category,o.full_name AS target_mentor_name,
    f.title AS offered_title,f.category AS offered_category,r.full_name AS requester_name
    FROM skill_exchange_requests x JOIN skill_offers t ON t.id=x.target_offer_id JOIN users o ON o.id=x.recipient_id
    JOIN skill_offers f ON f.id=x.offered_offer_id JOIN users r ON r.id=x.requester_id
    WHERE x.requester_id=$1 OR x.recipient_id=$1 ORDER BY x.created_at DESC LIMIT 100`,[req.user.id]);res.json({exchanges:rows});
}));
app.patch("/api/exchanges/:id",requireAuth,asyncRoute(async(req,res)=>{
  const id=idSchema.safeParse(req.params.id),parsed=z.object({status:z.enum(["accepted","declined","cancelled"])}).safeParse(req.body);if(!id.success||!parsed.success)return fail(res,400,"Invalid exchange request update.");
  const result=await inTransaction(async client=>{
    const request=(await client.query("SELECT * FROM skill_exchange_requests WHERE id=$1 FOR UPDATE",[id.data])).rows[0];if(!request)throw Object.assign(new Error("Exchange request not found."),{status:404});
    const isRecipient=request.recipient_id===req.user.id,isRequester=request.requester_id===req.user.id;
    if((parsed.data.status==="cancelled"&&!isRequester)||(parsed.data.status!=="cancelled"&&!isRecipient))throw Object.assign(new Error("You cannot update this exchange request."),{status:403});
    if(request.status!=="pending")throw Object.assign(new Error("This exchange request is no longer pending."),{status:409});
    const updated=(await client.query("UPDATE skill_exchange_requests SET status=$2,updated_at=now() WHERE id=$1 RETURNING *",[id.data,parsed.data.status])).rows[0];
    const recipient=isRequester?request.recipient_id:request.requester_id;
    await client.query("INSERT INTO notifications(user_id,title,message,type) VALUES($1,$2,$3,'exchange')",[recipient,`Skill exchange ${parsed.data.status}`,`Your skill exchange request was ${parsed.data.status}.`]);return updated;
  });res.json({exchange:result});
}));
app.get("/api/slots",asyncRoute(async(req,res)=>{
  const parsed=z.object({offerId:idSchema}).safeParse(req.query);if(!parsed.success)return fail(res,400,"A valid offerId is required.");
  const {rows}=await pool.query(`SELECT s.id,s.offer_id,s.start_time,s.end_time FROM time_slots s JOIN skill_offers o ON o.id=s.offer_id
    WHERE s.offer_id=$1 AND s.status='available' AND s.start_time>now() AND o.status='active' ORDER BY s.start_time`,[parsed.data.offerId]);res.json({slots:rows});
}));

app.post("/api/bookings",requireAuth,asyncRoute(async(req,res)=>{
  const parsed=z.object({slotId:idSchema}).safeParse(req.body),key=req.get("idempotency-key")?.trim();if(!parsed.success)return fail(res,400,"A valid slotId is required.");if(!key||key.length<8||key.length>120)return fail(res,400,"Send a unique Idempotency-Key header.");
  try{
    const booking=await inTransaction(async client=>{
      const previous=(await client.query("SELECT * FROM bookings WHERE learner_id=$1 AND idempotency_key=$2",[req.user.id,key])).rows[0];if(previous)return previous;
      const slot=(await client.query(`SELECT s.id,s.offer_id,s.start_time,s.end_time,s.status AS slot_status,o.mentor_id,o.credit_cost,o.title,o.status AS offer_status,m.status AS mentor_status,m.user_group AS mentor_group,l.user_group AS learner_group
        FROM time_slots s JOIN skill_offers o ON o.id=s.offer_id JOIN users m ON m.id=o.mentor_id JOIN users l ON l.id=$2 WHERE s.id=$1 FOR UPDATE OF s`,[parsed.data.slotId,req.user.id])).rows[0];
      if(!slot)throw Object.assign(new Error("Slot not found."),{status:404});
      const retry=(await client.query("SELECT * FROM bookings WHERE learner_id=$1 AND idempotency_key=$2",[req.user.id,key])).rows[0];if(retry)return retry;
      if(slot.slot_status!=="available")throw Object.assign(new Error("That slot has already been booked."),{status:409});if(slot.offer_status!=="active"||slot.mentor_status!=="active")throw Object.assign(new Error("This offer is unavailable."),{status:409});if(slot.mentor_id===req.user.id)throw Object.assign(new Error("You cannot book your own offer."),{status:400});if(new Date(slot.start_time)<=new Date())throw Object.assign(new Error("Past slots cannot be booked."),{status:400});if(slot.mentor_group!==slot.learner_group)throw Object.assign(new Error("This session is not available across these community groups."),{status:403});
      await client.query("SELECT id FROM users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE",[[req.user.id,slot.mentor_id]]);
      const active=(await client.query("SELECT id,slot_id FROM bookings WHERE learner_id=$1 AND status='booked' AND (SELECT start_time FROM time_slots WHERE id=slot_id)>now() FOR UPDATE",[req.user.id])).rows;
      if(active.length>=3)throw Object.assign(new Error("You can have up to 3 active bookings."),{status:409});
      const {rows:overlaps}=await client.query(`SELECT b.id FROM bookings b JOIN time_slots existing ON existing.id=b.slot_id
        WHERE b.learner_id=$1 AND b.status='booked' AND existing.start_time < $3 AND $2 < existing.end_time LIMIT 1`,[req.user.id,slot.start_time,slot.end_time]);if(overlaps.length)throw Object.assign(new Error("This overlaps another active session."),{status:409});
      const {rows:mentorOverlaps}=await client.query(`SELECT b.id FROM bookings b JOIN time_slots existing ON existing.id=b.slot_id
        WHERE b.mentor_id=$1 AND b.status='booked' AND existing.start_time < $3 AND $2 < existing.end_time LIMIT 1`,[slot.mentor_id,slot.start_time,slot.end_time]);if(mentorOverlaps.length)throw Object.assign(new Error("The mentor is already booked at that time."),{status:409});
      const wallet=(await client.query("SELECT id,balance FROM wallets WHERE user_id=$1 FOR UPDATE",[req.user.id])).rows[0];if(!wallet||wallet.balance<slot.credit_cost)throw Object.assign(new Error("Not enough credits."),{status:409});
      const inserted=await client.query(`INSERT INTO bookings(learner_id,mentor_id,offer_id,slot_id,credits_cost,idempotency_key)
        VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,[req.user.id,slot.mentor_id,slot.offer_id,slot.id,slot.credit_cost,key]);
      await client.query("UPDATE time_slots SET status='booked' WHERE id=$1",[slot.id]);await client.query("UPDATE wallets SET balance=balance-$2,updated_at=now() WHERE id=$1",[wallet.id,slot.credit_cost]);
      await client.query("INSERT INTO ledger_entries(wallet_id,booking_id,type,amount,idempotency_key,note) VALUES($1,$2,'booking',$3,$4,$5)",[wallet.id,inserted.rows[0].id,-slot.credit_cost,`booking:${inserted.rows[0].id}`,slot.title]);
      await client.query("INSERT INTO notifications(user_id,title,message,type,related_booking_id) VALUES($1,'Session booked',$2,'booking',$3),($4,'New learner booking',$5,'booking',$3)",[req.user.id,`Your booking for ${slot.title} is confirmed.`,inserted.rows[0].id,slot.mentor_id,`A learner booked ${slot.title}.`]);return inserted.rows[0];
    });res.status(201).json({booking});
  }catch(error){if(error.code==="23505"&&error.constraint==="one_active_booking_per_slot")return fail(res,409,"That slot has already been booked.");throw error;}
}));

app.get("/api/bookings",requireAuth,asyncRoute(async(req,res)=>{
  const {rows}=await pool.query(`SELECT b.*,o.title,o.category,s.start_time,s.end_time,l.full_name AS learner_name,m.full_name AS mentor_name,r.rating AS review_rating
    FROM bookings b JOIN skill_offers o ON o.id=b.offer_id JOIN time_slots s ON s.id=b.slot_id JOIN users l ON l.id=b.learner_id JOIN users m ON m.id=b.mentor_id LEFT JOIN reviews r ON r.booking_id=b.id
    WHERE b.learner_id=$1 OR b.mentor_id=$1 ORDER BY s.start_time DESC`,[req.user.id]);res.json({bookings:rows});
}));
app.post("/api/bookings/:id/cancel",requireAuth,asyncRoute(async(req,res)=>{
  const id=idSchema.safeParse(req.params.id);if(!id.success)return fail(res,400,"Invalid booking ID.");
  const result=await inTransaction(async client=>{
    const b=(await client.query(`SELECT b.*,s.id AS sid,s.start_time,w.id AS wallet_id FROM bookings b JOIN time_slots s ON s.id=b.slot_id JOIN wallets w ON w.user_id=b.learner_id WHERE b.id=$1 FOR UPDATE OF b,s`,[id.data])).rows[0];
    if(!b||b.learner_id!==req.user.id)return null;if(b.status!=="booked")throw Object.assign(new Error("Only active bookings can be cancelled."),{status:409});
    const refund=(new Date(b.start_time)-new Date())/3600000>=2?b.credits_cost:Math.floor(b.credits_cost/2);
    await client.query("UPDATE bookings SET status='cancelled',cancelled_at=now() WHERE id=$1",[b.id]);await client.query("UPDATE time_slots SET status='available' WHERE id=$1",[b.sid]);
    if(refund){await client.query("UPDATE wallets SET balance=balance+$2,updated_at=now() WHERE id=$1",[b.wallet_id,refund]);await client.query("INSERT INTO ledger_entries(wallet_id,booking_id,type,amount,idempotency_key,note) VALUES($1,$2,'refund',$3,$4,$5)",[b.wallet_id,b.id,refund,`refund:${b.id}`,`Cancellation refund (${refund}/${b.credits_cost})`]);}
    await client.query("INSERT INTO notifications(user_id,title,message,type,related_booking_id) VALUES($1,'Booking cancelled',$2,'booking',$3),($4,'Learner cancelled',$5,'booking',$3)",[b.learner_id,`Refund issued: ${refund} credits.`,b.id,b.mentor_id,`Booking ${b.public_code} was cancelled.`]);return {id:b.id,refund,status:"cancelled"};
  });if(!result)return fail(res,404,"Booking not found.");res.json({booking:result});
}));
app.post("/api/bookings/:id/complete",requireAuth,asyncRoute(async(req,res)=>{
  const id=idSchema.safeParse(req.params.id);if(!id.success)return fail(res,400,"Invalid booking ID.");
  const result=await inTransaction(async client=>{
    const b=(await client.query("SELECT b.*,s.start_time FROM bookings b JOIN time_slots s ON s.id=b.slot_id WHERE b.id=$1 FOR UPDATE OF b",[id.data])).rows[0];if(!b||b.mentor_id!==req.user.id)return null;if(b.status!=="booked")throw Object.assign(new Error("Only active bookings can be completed."),{status:409});if(new Date(b.start_time)>new Date())throw Object.assign(new Error("A session cannot be completed before it starts."),{status:409});
    const wallet=(await client.query("SELECT id FROM wallets WHERE user_id=$1 FOR UPDATE",[b.mentor_id])).rows[0];await client.query("UPDATE bookings SET status='completed',completed_at=now() WHERE id=$1",[b.id]);await client.query("UPDATE wallets SET balance=balance+$2,updated_at=now() WHERE id=$1",[wallet.id,b.credits_cost]);await client.query("INSERT INTO ledger_entries(wallet_id,booking_id,type,amount,idempotency_key,note) VALUES($1,$2,'earning',$3,$4,'Completed session')",[wallet.id,b.id,b.credits_cost,`earning:${b.id}`]);await client.query("INSERT INTO notifications(user_id,title,message,type,related_booking_id) VALUES($1,'Session completed','Your learner can now leave a review.','session',$2),($3,'Session completed','Credits were added to your wallet.','session',$2)",[b.learner_id,b.id,b.mentor_id]);return {id:b.id,status:"completed"};
  });if(!result)return fail(res,404,"Booking not found.");res.json({booking:result});
}));
app.get("/api/wallet",requireAuth,asyncRoute(async(req,res)=>{const {rows}=await pool.query("SELECT balance FROM wallets WHERE user_id=$1",[req.user.id]);res.json({balance:rows[0]?.balance??0});}));
app.get("/api/ledger",requireAuth,asyncRoute(async(req,res)=>{const {rows}=await pool.query("SELECT e.id,e.booking_id,e.type,e.amount,e.note,e.created_at FROM ledger_entries e JOIN wallets w ON w.id=e.wallet_id WHERE w.user_id=$1 ORDER BY e.created_at DESC LIMIT 200",[req.user.id]);res.json({entries:rows});}));
app.post("/api/reviews",requireAuth,asyncRoute(async(req,res)=>{
  const parsed=z.object({bookingId:idSchema,rating:z.number().int().min(1).max(5),comment:z.string().trim().max(2000).default("")}).safeParse(req.body);if(!parsed.success)return fail(res,400,"Provide a valid booking, rating, and comment.");
  const result=await inTransaction(async client=>{const b=(await client.query("SELECT * FROM bookings WHERE id=$1 FOR UPDATE",[parsed.data.bookingId])).rows[0];if(!b||b.learner_id!==req.user.id||b.status!=="completed")throw Object.assign(new Error("Only learners can review a completed session."),{status:403});return (await client.query("INSERT INTO reviews(booking_id,learner_id,mentor_id,rating,comment) VALUES($1,$2,$3,$4,$5) RETURNING *",[b.id,b.learner_id,b.mentor_id,parsed.data.rating,parsed.data.comment])).rows[0];});res.status(201).json({review:result});
}));
app.get("/api/notifications",requireAuth,asyncRoute(async(req,res)=>{const {rows}=await pool.query("SELECT id,title,message,type,related_booking_id,is_read,created_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100",[req.user.id]);res.json({notifications:rows});}));
app.post("/api/notifications/read",requireAuth,asyncRoute(async(req,res)=>{await pool.query("UPDATE notifications SET is_read=true WHERE user_id=$1 AND is_read=false",[req.user.id]);res.json({ok:true});}));
app.post("/api/reports",requireAuth,asyncRoute(async(req,res)=>{
  const parsed=z.object({reportedUserId:idSchema.optional(),offerId:idSchema.optional(),bookingId:idSchema.optional(),reason:z.string().trim().min(5).max(2000)}).refine(v=>v.reportedUserId||v.offerId||v.bookingId).safeParse(req.body);if(!parsed.success)return fail(res,400,"Provide an item to report and a reason (5–2000 characters).");
  const i=parsed.data;const {rows}=await pool.query("INSERT INTO reports(reporter_id,reported_user_id,offer_id,booking_id,reason) VALUES($1,$2,$3,$4,$5) RETURNING id,status,created_at",[req.user.id,i.reportedUserId||null,i.offerId||null,i.bookingId||null,i.reason]);res.status(201).json({report:rows[0]});
}));
app.post("/api/ai/ask",requireAuth,rateLimit({windowMs:60*60_000,limit:30,standardHeaders:"draft-7",legacyHeaders:false}),asyncRoute(async(req,res)=>{
  if(!aiClient)return fail(res,503,"AI Study Buddy is not configured yet. Add the API key to the server .env file.");
  const parsed=z.object({question:z.string().trim().min(2).max(2000),history:z.array(z.object({role:z.enum(["user","assistant"]),content:z.string().max(2000)})).max(10).default([])}).safeParse(req.body);
  if(!parsed.success)return fail(res,400,"Enter a question up to 2,000 characters.");
  const input=[...parsed.data.history,{role:"user",content:parsed.data.question}];
  try{
    const response=await aiClient.responses.create({model:process.env.OPENAI_MODEL||"gpt-6.3-astra",store:false,max_output_tokens:900,
      instructions:"You are SkillSwap's kind, age-appropriate study buddy for school students, college students, and adults. Reply in the same language as the question, including Hindi or Hinglish. Explain ideas clearly, ask helpful follow-up questions, and encourage learning rather than doing graded work dishonestly. Never ask for or repeat passwords, addresses, phone numbers, private contact details, or other sensitive personal information. If a young person describes immediate danger or harm, encourage them to contact a trusted adult or local emergency services. Do not present yourself as a human, teacher, or professional advisor. For medical, legal, financial, or crisis topics, give brief general information and recommend a qualified trusted adult or professional.",
      input});
    const answer=String(response.output_text||"").trim();if(!answer)return fail(res,502,"The AI could not create an answer. Please try again.");res.json({answer});
  }catch(error){console.error("AI request failed:",error.status||error.name||"unknown error");res.status(502).json({error:"AI is temporarily unavailable. Please try again shortly."});}
}));
app.post("/api/verifications",requireAuth,asyncRoute(async(req,res)=>{
  const parsed=z.object({skillCategory:z.string().trim().min(2).max(60),evidenceNote:z.string().trim().max(2000).default("")}).safeParse(req.body);if(!parsed.success)return fail(res,400,"Provide a skill category and a short evidence note.");
  const {rows}=await pool.query("INSERT INTO mentor_verifications(user_id,skill_category,evidence_note) VALUES($1,$2,$3) RETURNING id,status,created_at",[req.user.id,parsed.data.skillCategory,parsed.data.evidenceNote]);res.status(201).json({verification:rows[0]});
}));

app.get("/api/admin/offers",requireAuth,requireAdmin,asyncRoute(async(req,res)=>{const {rows}=await pool.query("SELECT o.*,u.full_name AS mentor_name FROM skill_offers o JOIN users u ON u.id=o.mentor_id WHERE o.status='pending_moderation' ORDER BY o.created_at");res.json({offers:rows});}));
app.get("/api/admin/reports",requireAuth,requireAdmin,asyncRoute(async(req,res)=>{const {rows}=await pool.query("SELECT * FROM reports WHERE status IN ('open','reviewing') ORDER BY created_at");res.json({reports:rows});}));
app.get("/api/admin/verifications",requireAuth,requireAdmin,asyncRoute(async(req,res)=>{const {rows}=await pool.query("SELECT v.*,u.full_name,u.user_group FROM mentor_verifications v JOIN users u ON u.id=v.user_id WHERE v.status='pending' ORDER BY v.created_at");res.json({verifications:rows});}));
app.patch("/api/admin/verifications/:id",requireAuth,requireAdmin,asyncRoute(async(req,res)=>{
  const id=idSchema.safeParse(req.params.id),parsed=z.object({status:z.enum(["approved","rejected"])}).safeParse(req.body);if(!id.success||!parsed.success)return fail(res,400,"Invalid verification update.");
  const {rows}=await pool.query("UPDATE mentor_verifications SET status=$2,reviewer_id=$3,reviewed_at=now() WHERE id=$1 RETURNING *",[id.data,parsed.data.status,req.user.id]);if(!rows[0])return fail(res,404,"Verification not found.");
  if(parsed.data.status==="approved")await pool.query("UPDATE skill_offers SET verified_at=now() WHERE mentor_id=$1 AND category=$2",[rows[0].user_id,rows[0].skill_category]);
  await pool.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,'mentor_verification_reviewed','mentor_verification',$2,$3)",[req.user.id,id.data,JSON.stringify({status:parsed.data.status})]);res.json({verification:rows[0]});
}));
app.get("/api/admin/users",requireAuth,requireAdmin,asyncRoute(async(req,res)=>{const {rows}=await pool.query("SELECT id,full_name,email,user_group,role,status,guardian_consent_status,created_at FROM users ORDER BY created_at DESC LIMIT 200");res.json({users:rows});}));
app.patch("/api/admin/users/:id",requireAuth,requireAdmin,asyncRoute(async(req,res)=>{
  const id=idSchema.safeParse(req.params.id),parsed=z.object({status:z.enum(["active","suspended","closed"]),guardianConsentStatus:z.enum(["approved","rejected"]).optional()}).safeParse(req.body);if(!id.success||!parsed.success)return fail(res,400,"Invalid account review update.");if(id.data===req.user.id&&parsed.data.status!=="active")return fail(res,400,"Use another administrator to suspend your own account.");
  const current=(await pool.query("SELECT id,user_group FROM users WHERE id=$1",[id.data])).rows[0];if(!current)return fail(res,404,"Account not found.");if(current.user_group==="junior"&&parsed.data.status==="active"&&parsed.data.guardianConsentStatus!=="approved")return fail(res,409,"A junior account requires separately verified guardian approval before activation.");
  const consent=parsed.data.guardianConsentStatus||(current.user_group==="junior"?"rejected":"not_required");const {rows}=await pool.query("UPDATE users SET status=$2,guardian_consent_status=CASE WHEN user_group='junior' AND $2='active' THEN 'approved' WHEN user_group='junior' AND $2<>'active' AND $3='rejected' THEN 'rejected' ELSE guardian_consent_status END,updated_at=now() WHERE id=$1 RETURNING id,full_name,user_group,role,status,guardian_consent_status",[id.data,parsed.data.status,consent]);
  await pool.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,'account_status_changed','user',$2,$3)",[req.user.id,id.data,JSON.stringify({status:parsed.data.status,guardianConsentStatus:parsed.data.guardianConsentStatus||null})]);res.json({user:rows[0]});
}));
app.get("/api/admin/wallet-audit",requireAuth,requireAdmin,asyncRoute(async(req,res)=>{const {rows}=await pool.query(`SELECT u.id,u.full_name,w.balance,COALESCE(sum(e.amount),0)::int AS ledger_total,w.balance-COALESCE(sum(e.amount),0)::int AS difference
    FROM users u JOIN wallets w ON w.user_id=u.id LEFT JOIN ledger_entries e ON e.wallet_id=w.id GROUP BY u.id,u.full_name,w.balance ORDER BY abs(w.balance-COALESCE(sum(e.amount),0)) DESC LIMIT 200`);res.json({wallets:rows});}));
app.get("/api/admin/metrics",requireAuth,requireAdmin,asyncRoute(async(req,res)=>{
  const {rows}=await pool.query(`SELECT
    (SELECT count(*)::int FROM users WHERE status='active') AS active_students,
    (SELECT count(*)::int FROM bookings WHERE status='completed') AS completed_sessions,
    (SELECT count(*)::int FROM (SELECT learner_id FROM bookings WHERE status='completed' GROUP BY learner_id HAVING count(*)>1) repeats) AS repeat_learners,
    (SELECT count(*)::int FROM bookings WHERE status='cancelled') AS cancelled_sessions,
    (SELECT count(*)::int FROM bookings) AS total_bookings`);const m=rows[0];res.json({metrics:{...m,cancellation_rate:m.total_bookings?Number((m.cancelled_sessions/m.total_bookings).toFixed(3)):0}});
}));
app.patch("/api/admin/reports/:id",requireAuth,requireAdmin,asyncRoute(async(req,res)=>{
  const id=idSchema.safeParse(req.params.id),parsed=z.object({status:z.enum(["reviewing","resolved","dismissed"])}).safeParse(req.body);if(!id.success||!parsed.success)return fail(res,400,"Invalid report update.");
  const {rows}=await pool.query("UPDATE reports SET status=$2,resolved_at=CASE WHEN $2 IN ('resolved','dismissed') THEN now() ELSE NULL END WHERE id=$1 RETURNING *",[id.data,parsed.data.status]);if(!rows[0])return fail(res,404,"Report not found.");await pool.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,'report_status_changed','report',$2,$3)",[req.user.id,id.data,JSON.stringify({status:parsed.data.status})]);res.json({report:rows[0]});
}));
app.patch("/api/admin/offers/:id",requireAuth,requireAdmin,asyncRoute(async(req,res)=>{
  const id=idSchema.safeParse(req.params.id),parsed=z.object({status:z.enum(["active","rejected","removed"])}).safeParse(req.body);if(!id.success||!parsed.success)return fail(res,400,"Invalid offer moderation update.");
  const {rows}=await pool.query("UPDATE skill_offers SET status=$2,verified_at=CASE WHEN $2='active' THEN now() ELSE verified_at END,updated_at=now() WHERE id=$1 RETURNING *",[id.data,parsed.data.status]);if(!rows[0])return fail(res,404,"Offer not found.");await pool.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES($1,'offer_moderated','skill_offer',$2,$3)",[req.user.id,id.data,JSON.stringify({status:parsed.data.status})]);res.json({offer:rows[0]});
}));

app.use((req,res)=>res.status(404).json({error:"API route not found."}));
app.use((error,req,res,next)=>{
  if(error.status)return res.status(error.status).json({error:error.message});
  if(error.code==="23505")return res.status(409).json({error:"This action conflicts with existing data."});
  console.error(error);res.status(500).json({error:"Something went wrong."});
});

const server=app.listen(Number(process.env.PORT||4000),()=>console.log(`SkillSwap API listening on port ${process.env.PORT||4000}`));
for(const signal of ["SIGINT","SIGTERM"])process.on(signal,()=>server.close(async()=>{await pool.end();process.exit(0);}));
