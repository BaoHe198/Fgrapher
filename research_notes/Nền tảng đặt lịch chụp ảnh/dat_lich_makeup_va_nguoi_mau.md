# Booking platforms for beauty professionals (makeup/hair) and for models, talent and creative crews — UI and feature notes, 2025-2026

Research date: 17/11/2026. Method notes that apply to every section:

- Most numbers come from the platforms' own pricing/help pages (primary but promotional) or from review sites and competitor comparison pages (flagged where used). Prices are US unless stated.
- Several primary sites refused automated fetches (HTTP 403): `help.backstage.com`, `backstage.com`, `modelmanagement.com`, `petapixel.com`. Claims about them rest on search-result extracts of those pages, not a full read — treat as lower confidence.
- No Reddit threads surfaced in any search; "what pros complain about" is drawn from Trustpilot, Capterra, forum and petition pages instead.
- Status flags (shut down / pivoted / ownership): see the last section's findings and each section's Gaps.

## 1. Calendar and availability UX (slots, duration and buffers, recurring hours, waitlists, last-minute openings, rescheduling)

### Takeaway

The beauty apps all converge on the same pattern: the customer never sees a raw calendar, only bookable start times computed from service duration + extra/processing time + lead-time rules, and every cancellation is automatically recycled through a waitlist. The differentiators are the waitlist offer rule (first-in-line vs. offer-to-all), "early access" SMS for a sooner slot, and self-service rescheduling straight from the reminder message.

### Cited Findings

- Booksy's calendar feature list (single "Pro" plan): "Drag-and-drop scheduling on web, tablet, and mobile", "Avoid gaps between services", "Parallel bookings", "Easily block time off", an iOS home-screen widget showing the day's schedule, and "Set lead time required for clients to schedule or reschedule their appointment". — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans)
- Booksy lists an "Automated waitlist [that] fills last-minute openings automatically". — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans)
- Booksy changelog: 12 Jan 2026, the waitlist moved into the Biz app with a "!" alert on the Calendar icon and a Waitlist button on days where clients are waiting, showing their contact info; 8 Jul 2026, staff can contact waitlisted clients, convert a waitlist entry into a booking, delete entries, and see waitlist badges on the calendar from any device. — [Booksy What's new](https://biz.booksy.com/whats-new/booksy-in-chatgpt)
- Booksy changelog, 10 Apr 2026: staff ratings are shown during booking, and if the preferred staff member is unavailable, highly rated available team members are suggested instead. — [Booksy What's new](https://biz.booksy.com/whats-new/booksy-in-chatgpt)
- Booksy changelog, 15 Oct 2026: clients who enable the Booksy plugin in ChatGPT see real-time availability in the chat and confirm on the Booksy page; a pro's open slots appear alongside other nearby pros. — [Booksy What's new](https://biz.booksy.com/whats-new/booksy-in-chatgpt)
- Fresha scheduling: shifts per staff member with real-time team availability; blocked time for lunch/training/holidays; "extra time" added per service so the calendar reflects the real length; resources (rooms, equipment) assignable to services; forms/patch-test requests completed before the appointment; group appointments where several clients book together, timings are aligned, staff auto-assigned, and the group pays in one checkout. — [Fresha scheduling features](https://www.fresha.com/en-GB/for-business/features/scheduling)
- Fresha waitlist has three offer rules: notify "first in line, high-value first, or offer to all with the first to book securing the slot". — [Fresha scheduling features](https://www.fresha.com/en-GB/for-business/features/scheduling)
- Fresha waitlist setting lives at Settings > Scheduling > Waitlist appointments with two modes, "You pick" (manual review) or "Automatically book" (clients are auto-notified); by default clients who join online are automatically offered a slot, and if the first client does not book within the set timeframe the next client is notified. — [Fresha help: waitlist settings](https://www.fresha.com/help-center/knowledge-base/calendar/259-set-up-and-manage-your-waitlist)
- Fresha claims (own marketing): 500M+ appointments a year, "75% fewer cancellations" for businesses using automated scheduling tools, "50% fewer empty slots" from smart waiting lists + confirmations + no-show tools. — [Fresha scheduling features](https://www.fresha.com/en-GB/for-business/features/scheduling)
- Fresha also has "Smart pricing": dynamic rules that adjust prices for busy and quiet periods. — [Fresha scheduling features](https://www.fresha.com/en-GB/for-business/features/scheduling)
- StyleSeat: clients can join a pro's waitlist and separately sign up to be notified of last-minute cancellations. — [StyleSeat blog: client waitlist](https://www.styleseat.com/blog/introducing-client-waitlist/)
- StyleSeat "Early Access": when a last-minute opening appears, clients who already hold a later appointment can get an SMS offering the earlier slot; the client is notified every time there is a cancellation for the service they signed up for; a pro who does not want a cancelled slot refilled is told to create a personal appointment to block it. — [StyleSeat help: Early Access to New Openings](https://help.styleseat.com/support/solutions/articles/69000469744-early-access-to-new-openings); [StyleSeat help: how StyleSeat keeps your schedule full](https://help.styleseat.com/support/solutions/articles/69000838590-early-access-how-styleseat-keeps-your-schedule-full)
- StyleSeat: clients reschedule straight from their confirmation or reminder message with no back-and-forth, and the pro is notified instantly. — [StyleSeat appointment scheduling page](https://www.styleseat.com/join/appointment-scheduling)
- Square Appointments: "processing time" on a service accounts for downtime (e.g. hair colour developing) and lets other clients be booked into that downtime; waitlist "automatically fills cancellation openings", clients join from the booking site and are notified when an opening occurs; one waitlist per location; waitlist and processing time are Plus-tier features. — [Square Appointments features (GB)](https://squareup.com/gb/en/appointments/features); [Square Appointments pricing](https://square.com/us/en/appointments/pricing)
- GlossGenius: automated waitlist is a Gold-plan feature ($56/month monthly, $48 annual); login-free 24/7 online booking is on every plan. — [GlossGenius pricing](https://glossgenius.com/pricing)
- Glamsquad (on-location): no physical salons; the service happens at whatever address the customer enters (home, hotel, office, venue); gate codes / doorbell / entry instructions are added as a note at booking. — [Glamsquad how it works](https://glamsquad.com/how-it-works)
- Snappr (on-demand photographers): "choose a time, a location, and a photographer", booking in under two minutes; edited photos delivered in the app within 48 hours (72 for events, 96 for weddings). — [Snappr FAQ](https://www.snappr.com/faq)

### Inferences

- The reproducible pattern for a request-based marketplace (provider confirms within 48h) is: (a) per-service duration + a provider-set "extra time" that silently pads the slot — for on-location makeup/photography this is where travel time belongs; (b) a minimum lead time for booking and for rescheduling; (c) a "notify me if an earlier slot opens" opt-in on the customer side; (d) reschedule link inside every reminder.
- Fresha's three waitlist offer rules are a ready-made design: "offer to all, first to confirm wins" suits last-minute openings; "first in line" suits fairness.
- Booksy's "suggest another highly rated available pro when the preferred one is busy" is a direct answer to a declined or expired request: instead of a dead end, offer similar available providers for the same date.
- Group appointments (Fresha) are the closest beauty-app analogue to bridal-party makeup: several people, one checkout, aligned timings.

### Gaps

- No platform page read here documents a dedicated "travel time/travel buffer" setting; Fresha's page mentions only "extra time" per service and Square's results mention only processing time. Whether Vagaro/Square/Acuity-type tools expose travel buffers for mobile pros was not confirmed.
- Recurring/repeat appointments, time-zone setup and colour-coding were not described on any page retrieved.
- Urban Company's slot-picker mechanics (lead times, how slots are grouped) were not found; only that the customer chooses a service and time slot and can reschedule/cancel in the app.
- Vagaro's calendar specifics were not retrieved from a primary source.

## 2. Reducing no-shows and ghosting (reminders, deposits, card-on-file, cancellation windows, response-time badges, expiry)

### Takeaway

Card-on-file cancellation fees and upfront deposits are the industry default for no-shows, with "trusted client" exemptions and automatic charging; none of that is available to a marketplace where payment is off-platform. The transferable parts are reminders, visible policies, response-speed badges with explicit thresholds, and client blocking.

### Cited Findings

- Booksy No-Show Protection has two tools: deposits (full, partial or fixed price, charged at booking and applied to the bill; kept if the client no-shows) and cancellation fees (card on file; the pro sets which services need it, the percentage of the service price, and how much notice is needed for free cancellation/rescheduling; the fee can be processed, waived, or charged automatically). — [Booksy No-Show Protection](https://biz.booksy.com/en-us/features/no-show-protection)
- Booksy "Trusted Clients" bypass prepayments and cancellation fees; the pro can also "discreetly block" a client from booking online; the cancellation policy is displayed on the pro's public profile. — [Booksy No-Show Protection](https://biz.booksy.com/en-us/features/no-show-protection); [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans)
- Booksy's own claims: 20% fewer cancellations with cancellation fees; up to $400 recovered revenue/month with deposits; "appointment notifications can cut your no-shows in half". — [Booksy No-Show Protection](https://biz.booksy.com/en-us/features/no-show-protection)
- Booksy changelog: 3 Apr 2026, pre-authorisation hold for the fee amount on "high-risk" bookings (clients with failed past transactions), released when the appointment completes; 10 Aug 2026, a client can no longer delete the card on file while it covers an active booking with a cancellation fee; 16 Feb 2026, booking policies and health/safety rules shown prominently on the profile (Settings > Business Details > Policies and safety). — [Booksy What's new](https://biz.booksy.com/whats-new/booksy-in-chatgpt)
- StyleSeat charges the client a $2.35 booking fee per booking and claims this client-side fee reduces no-shows by more than 80% (company claim, unverified). — [StyleSeat: how much does StyleSeat cost](https://www.styleseat.com/blog/how-much-does-styleseat-cost/)
- Fresha: card confirmation or deposits can be required, plus cancellation policies and no-show protection. — [Fresha scheduling features](https://www.fresha.com/en-GB/for-business/features/scheduling)
- Fresha reminder channels and limits (pricing page as served on 17/11/2026, in VND): automated email and app notifications free and unlimited; automated text/WhatsApp 20 free per month, then ₫1,600–₫8,000 per WhatsApp message. — [Fresha pricing](https://fresha.com/pricing)
- A 2026 Capterra reviewer reported that clients could enter an invalid card number and still book with Fresha's no-show/late-cancellation protection on. — [Capterra: Fresha reviews](https://www.capterra.com/p/142138/Fresha/reviews/)
- Square Appointments: Plus/Premium subscribers can configure cancellation and no-show payment policies and charge the card on file; Square cautions that a no-show fee may only be chargeable where the policy is clearly disclosed and the customer authorised it, depending on local law. — [Square cancellation policy feature](https://squareup.com/us/en/appointments/features/cancellation-policy); [Square Appointments pricing](https://square.com/us/en/appointments/pricing)
- GlossGenius lists built-in deposits, cancellation/no-show policies, card-on-file policies and client banning. — [GlossGenius pricing](https://glossgenius.com/pricing)
- Glamsquad's day-dependent cancellation window (one help article): Mon–Thu free cancellation up to 4 hours before, full charge inside 4 hours; Fri–Sun free up to 12 hours before, $25 fee if cancelled 4–12 hours before. Other Glamsquad pages state the policy differently, so the live policy is unconfirmed. — [Glamsquad help: cancellation policy](https://help.glamsquad.com/en/articles/12092199-what-is-the-glamsquad-cancellation-policy); [Glamsquad how it works](https://glamsquad.com/how-it-works)
- Glamsquad events: 50% non-refundable deposit at booking; cancelling within 14 days of the event costs 20% of the total; wedding changes within 3 days of start (timing, number of services, location) may incur fees. — [Glamsquad help: event cancellation policy](https://help.glamsquad.com/en/articles/12096276-what-is-the-event-cancellation-policy); [Glamsquad help: wedding change policy](https://help.glamsquad.com/en/articles/12532159-what-is-the-wedding-change-or-modification-policy)
- Urban Company (India), secondhand: cancelling/rescheduling more than 3 hours before carries no fee, inside 3 hours is charged, and no fee applies if no professional has been assigned yet. — [Consumer complaint describing the 3-hour rule](https://www.consumercomplaints.in/urban-company-refund-for-cancellation-charged-more-than-3-hours-before-service-c3529820)
- Snappr: a booking cannot be cancelled inside 24 hours; short-notice rescheduling depends on the photographer and carries a fee equal to the booking price. — [Snappr FAQ](https://www.snappr.com/faq)
- Response-speed badges with explicit thresholds: WeddingWire shows a badge above the "Request pricing" button when the vendor responds to at least 50% of leads and sends the first reply within 24 hours at least 50% of the time; The Knot's vendor material describes a "Quick Responder" badge for replying to at least 80% of new leads within 24 hours (the two thresholds differ — both are the platforms' own pages). — [WeddingWire Storefront Badges](https://vendorsupport.weddingwire.com/hc/en-us/articles/15301159953940-Storefront-Badges); [The Knot / WeddingPro Storefront Badges](https://weddingpro.zendesk.com/hc/en-us/articles/49398462132884-Storefront-Badges)
- Fiverr defines two public metrics: response rate = percentage of first responses to new messages sent within 24 hours; response time = average hours to respond to a new inbox message. Response rate is a level gate (80% for Level 1, 90% for Level 2 and Top Rated). — [Fiverr help: response time and rate](https://help.fiverr.com/hc/en-us/articles/360011451678); [Fiverr help: Achieving levels](https://help.fiverr.com/hc/en-us/articles/360010560118-Achieving-levels)
- Thumbtack (forum-sourced, not official): Top Pros are said to respond to new customers within 24 hours at least 75% of the time, and pros describe a Platinum rewards tier needing a 75% reply rate within an hour. — [Thumbtack community thread](https://community.thumbtack.com/discussion/comment/2358/)
- WeddingPro publishes vendor guidance on "how to avoid getting ghosted" by couples, i.e. ghosting runs both ways on lead marketplaces. — [WeddingPro: how to avoid getting ghosted](https://pros.weddingpro.com/how-to-avoid-getting-ghosted/)
- Vietnam messaging context: Zalo ZNS messages must use templates pre-approved by Zalo; billing is per successfully delivered message; one vendor blog estimates about 300 VND per message (unofficial); Infobip's guidance says only one message per transaction is allowed (its example is a payment reminder), which may limit multi-step reminders. — [Infobip Zalo compliance guidelines](https://www.infobip.com/docs/zalo/compliance-guidelines.md); [Worldfone blog on ZNS](https://worldfone.cloud/blog/zns-giai-phap-giup-tang-giao-tiep-toi-da-voi-khach-hang-qua-zalo)

### Inferences

- With payment off-platform, the deposit/card-on-file toolbox is unavailable; the equivalents that do not need a payment rail are: a provider-written cancellation policy displayed on the profile and restated at request time (Booksy's Feb 2026 change), a "trusted client" flag, quiet client blocking, and no-show marking that feeds a customer-side reliability signal.
- Response-speed badges work best when the threshold is published (WeddingWire 50%/24h, The Knot 80%/24h, Fiverr 80–90%/24h). Since requests already expire after 48h, a "replies within 24h, X% of the time" badge is computable from existing data.
- StyleSeat's claim that a small client-side fee cuts no-shows is a commitment-device argument; the non-monetary analogue is an explicit confirm step ("Xác nhận tôi sẽ đến") in the reminder.
- Booksy's pre-authorisation only for "high-risk" clients shows risk-tiering: stricter rules for customers with a history of no-shows, lighter for trusted ones.

### Gaps

- No independent (non-vendor) measurement of how much reminders/deposits reduce no-shows was found; every percentage above is a company claim.
- No official Zalo ZNS rate card or sample appointment template was found; the 300 VND figure is from a reseller blog. Whether a confirmation plus one reminder for the same booking satisfies ZNS frequency rules is unconfirmed.
- "Usually replies in X" wording on beauty apps (StyleSeat/Booksy/Fresha) was not found; the badge evidence comes from wedding directories and freelance marketplaces.
- How any platform marks no-shows on the customer's record (and whether customers see it) was not documented in the pages retrieved.

## 3. Service menus (services, durations, add-ons, price ranges, before/after galleries, looks, trials, on-location travel fees)

### Takeaway

Evidence here is thinner than for scheduling: the retrieved pages confirm per-service duration/extra time, per-service deposit rules, dynamic pricing and explicit on-location surcharges shown at checkout, but not the detailed menu layouts (add-on pickers, "looks" catalogues, bridal trials) the question asks about.

### Cited Findings

- Fresha lets a business add extra time to individual services and set pricing rules by staff experience level; "Smart pricing" adjusts prices for busy/quiet periods. — [Fresha scheduling features](https://www.fresha.com/en-GB/for-business/features/scheduling)
- Booksy's deposit/cancellation rules are set per service (which services require a deposit or fee, and what percentage of that service's cost). — [Booksy No-Show Protection](https://biz.booksy.com/en-us/features/no-show-protection)
- StyleSeat "Smart Pricing" is optional surge pricing: when demand is high it raises the price the client pays; StyleSeat takes 5.5% of the service price (max $16.50) and claims an average of $7,200/year extra for pros (company claim). — [StyleSeat: how much does StyleSeat cost](https://www.styleseat.com/blog/how-much-does-styleseat-cost/)
- Booksy promotions are typed: "Happy Hour, Flash Sale, or Last Minute Discount". — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans)
- Glamsquad "destination fee": a flat per-professional surcharge of $25–$35 for hotel and similar bookings (South Florida $35, Las Vegas $25), not charged in all markets or at all addresses, and shown on the checkout screen before confirming. — [Glamsquad help: what is a destination fee](https://help.glamsquad.com/en/articles/14082094-what-is-a-destination-fee); [Glamsquad help: destination fee](https://help.glamsquad.com/en/articles/12592001-what-is-the-destination-fee)
- Glamsquad treats weddings and events as separate products with their own payment, deposit and change policies (distinct help articles for bridal payment, event cancellation, wedding modification). — [Glamsquad help: bridal/wedding payment](https://help.glamsquad.com/en/articles/12096272-how-does-payment-work-for-a-bridal-or-wedding-appointment)
- Booksy and GlossGenius attach intake forms / liability waivers to bookings ("Customizable intake forms or liability waivers"; GlossGenius forms and waivers on Gold). — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans); [GlossGenius pricing](https://glossgenius.com/pricing)
- Booksy client cards store "private notes, photos, and history" per client (the place where a pro keeps the look/formula used last time). — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans)
- Peerspace (studio/location rental) lets hosts attach add-ons — services, equipment and more — to a listing, purchasable at checkout; some studio listings sell in-house photographer/videographer/makeup artist or lighting gear this way. — [Peerspace add-ons press release (2019)](https://prnewswire.com/news-releases/peerspace-launches-add-ons-allowing-hosts-to-add-unique-services-equipment-and-more-to-listings-300975777.html)
- Snappr publishes one all-inclusive hourly rate ($89/hr on its pricing page) rather than per-photographer menus. — [Snappr pricing](https://www.snappr.com/photography-pricing)
- Fiverr's packaged-service model sells usage rights as a line item: a "Commercial Use" licence is described as perpetual, exclusive, non-transferable and worldwide, with a one-year variant running 12 months from delivery with an option to extend. — [Fiverr help: "For Commercial Use" license details](https://help.fiverr.com/hc/en-us/articles/37555186939921--For-Commercial-Use-license-details)

### Inferences

- A travel surcharge should be a named, separate line shown before the request is sent (Glamsquad's "destination fee" pattern), not folded into the service price.
- Weddings/events deserve their own service type with a longer cancellation window and a required trial/consultation step — Glamsquad separates them at policy level.
- Peerspace's host add-ons are a model for a studio selling "makeup artist on site" or lighting as optional extras on a studio booking.
- Fiverr's licence add-on shows how usage rights (personal / commercial / 1-year) can be a structured field on a photography or model booking rather than free text in chat.

### Gaps

- Not found: how StyleSeat/Booksy/Fresha/Vagaro display add-ons and price ranges ("from X") in the customer-facing menu; before/after gallery features for makeup; "looks" catalogues; bridal trial-session products. These need hands-on app inspection.
- "The Glam App" was not found as a distinct product in searches; results only returned Glamsquad. Its current status is unknown.
- Urban Company's package/add-on builder for salon-at-home was not retrieved.

## 4. Provider growth tools (CRM, rebooking, slow-day promotions, review requests, share links, social "book now", analytics, onboarding)

### Takeaway

Every beauty platform bundles the same growth kit — shareable booking link + QR code, Instagram/Facebook/Google booking buttons, automated campaigns, typed promotions for slow slots, client cards — and the newer frontier is distribution through AI assistants and "AI receptionist"-type add-ons.

### Cited Findings

- Booksy share/distribution surface: "Instagram and Facebook booking integration", "Reserve with Google" (bookings from Google Search and Maps), "Booking link to share with clients", "Custom booking QR code", "Website booking widget", free marketplace listing. — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans)
- Booksy marketing: unlimited email and push marketing, 2,000 free marketing SMS per month, automated customisable text/email campaigns, promotions ("Happy Hour, Flash Sale, or Last Minute Discount"), and a "built-in social media post and digital flyer creator". — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans)
- Booksy CRM: client cards with private notes, photos and history; tag and sort clients; "exclusive booking permissions for trusted clients"; discreet blocking. — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans)
- Booksy changelog, 22 Apr 2026: a WhatsApp icon on each client card opens a chat with that client's number. — [Booksy What's new](https://biz.booksy.com/whats-new/booksy-in-chatgpt)
- Booksy "automatically collect[s] and display[s] client reviews"; since 18 Dec 2025 clients can filter reviews by rating or staff member and sort by date. — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans); [Booksy What's new](https://biz.booksy.com/whats-new/booksy-in-chatgpt)
- Booksy "Boost" = paid marketplace visibility, charged as 30% of a Boost client's first visit (US); the UK page is reported to say 40% of the first booking, minimum £10. — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans); [Booksy features (GB)](https://biz.booksy.com/en-gb/features)
- Fresha: direct booking links, Facebook bookings and Instagram bookings are free channels; returning marketplace clients never incur a fee; Meta Pixel and Google Analytics integrations are free; paid add-ons include "Google Rating Boost", "Client Loyalty", "Insights" (analytics, per bookable team member), "AI Concierge" and "Smart Website". — [Fresha pricing](https://fresha.com/pricing)
- GlossGenius: custom booking website on Standard; Google booking + reviews on Gold; email and text marketing (500 text credits on Gold, 2,500 on Platinum); appointment, waitlist and rebooking reminders; "automated review prompts with receipts"; reports, client insights, Google Marketing Analytics and pixel tracking. — [GlossGenius pricing](https://glossgenius.com/pricing)
- StyleSeat's $35 plan includes a marketplace profile, an "AI assistant" that books appointments and runs marketing campaigns, client notes/service history/photos, automated reminders and marketing, and reports on business, clients, marketing and revenue; a custom website is a $10/month add-on. — [StyleSeat: how much does StyleSeat cost](https://www.styleseat.com/blog/how-much-does-styleseat-cost/)
- Staff Me Up (crew): free "Basic" gives 5 job applications, "Highlight Relevant Credits", unlimited work alerts and saved applications; Premium ($19.99/month, or $149.99/year) adds unlimited applications, "Promote Your Applications", "Job Analytics" and "Feature Your Resume". — [Staff Me Up: which plan is right for me](https://support.staffmeup.com/en/articles/11721473)
- Backstage tells performers a complete profile is the first step, and lets them choose whether the Talent Profile is public or private and hide it from the Talent Database and from Google search. — [Backstage: why a complete profile is your first step](https://www.backstage.com/discover/why-a-complete-backstage-profile-is-your-first-step-to-success-78365/); [Backstage: using your account](https://www.backstage.com/managing-actor-profile/)
- Upwork makes profile completeness and up-to-date availability conditions for its Top Rated badge (100% complete profile). — [Upwork help: Top Rated and Rising Talent](https://support.upwork.com/hc/en-us/articles/211063568-Top-Rated-and-Rising-Talent)
- Contra pays a referral reward (up to $50) when someone joins through a collaborator invite sent while tagging them on a portfolio project. — [Contra: Introducing Project Collaborators](https://contra.com/blog/project-collaborators)

### Inferences

- The minimum credible growth kit for a subscription-paying provider is: personal booking link, QR code, an Instagram/TikTok/Facebook bio link, a flyer/post generator, and a "last-minute discount" promotion type tied to empty calendar days.
- Tying a status badge to a 100%-complete profile (Upwork) is a stronger nudge than a passive completeness meter.
- A WhatsApp shortcut on the client card (Booksy) translates directly to a Zalo shortcut for Vietnam.
- Contra's invite-on-tag loop is a zero-cost acquisition channel: crediting a makeup artist or model who is not yet on the platform invites them.

### Gaps

- No page retrieved shows an explicit profile-completeness meter or onboarding checklist UI on the beauty apps.
- TikTok "book now" integrations were not mentioned on any pricing/feature page read; only Instagram, Facebook and Google.
- Rebooking-prompt mechanics (timing, copy, who triggers them) were listed as features but not described.
- Vagaro's growth tooling was not confirmed from a primary source.

## 5. Model/talent specifics (comp-card profiles, casting calls, application flows, safety, releases, anti-harassment and anti-scam)

### Takeaway

The casting platforms' strongest reproducible safety controls are editorial: human review of every job post, a visible "not yet vetted" banner, mandatory up-front disclosure of pay and sensitive requirements, and in-platform applications that hide contact details. ModelMayhem is the cautionary case — a US appeals court let a failure-to-warn claim against its owner proceed after predators used the site to lure models.

### Cited Findings

- Backstage casting editors "edit and review every post", correct errors and remove scams and inappropriate material; vague descriptions lead to fewer applicants, delayed approval, a follow-up email from the casting team and possible account suspension. — [Backstage help: posting a casting notice](https://help.backstage.com/en/articles/12633256-posting-a-casting-notice)
- Backstage shows a yellow "Instant Access" banner on casting calls that an editor has not yet vetted; scams are usually caught quickly but a backlog can delay action by a few hours. — [Backstage: how to spot a casting scam](https://www.backstage.com/magazine/article/how-to-spot-a-casting-scam-72880/)
- Backstage: sensitive requirements must be disclosed up front in the notice; failing to reveal them and having them discovered later results in account suspension. — [Backstage help: posting a casting notice](https://help.backstage.com/en/articles/12633256-posting-a-casting-notice)
- Backstage pay disclosure: the posting form asks "Will you be paying talent?"; unpaid or deferred-pay listings carry a "Not Paid" label; pay-transparency rules vary by location. — [Backstage help: posting a casting notice](https://help.backstage.com/en/articles/12633256-posting-a-casting-notice); [Backstage help: pay transparency](https://help.backstage.com/en/articles/12633185-learn-more-about-pay-transparency)
- Backstage advises applying through its own submission system rather than email because that keeps the applicant's email address hidden from the poster; it warns about obfuscated addresses such as "casting [@] example [dot] com". — [Backstage: what actors should know about audition scams](https://www.backstage.com/magazine/article/avoid-casting-scam-3410/)
- UK union Equity's guidance (reported by Backstage): be cautious of social-media postings; avoid auditions at someone's home or a hotel room; leave if you are the only person there on arrival. — [Backstage: Equity UK guidelines](https://www.backstage.com/magazine/article/how-to-tell-casting-call-legit-equity-guidelines-74781/)
- Casting Networks' posting guidelines cap a posted pay range to a spread of $300 between low and high. — [Casting Networks: guidelines for posting a project](https://support.castingnetworks.com/en/articles/13092289)
- Backstage profile/application flow: profiles hold headshots, video reels, audio samples, credits and skills; when applying, the performer picks which headshots and reels to send and adds a personal note; a Talent Dashboard lists applications filterable by status. — [Backstage: how Backstage works for performers](https://www.backstage.com/member-benefits/performers/); [Backstage: how to apply for jobs](https://www.backstage.com/discover/how-to-apply-for-jobs-on-backstage-and-get-more-of-them-78441/)
- Backstage Talent Database search filters: name, age range, gender, ethnicity, location, union status, body type, hair colour, eye colour, height, keywords, skills. — [Backstage launches new Talent Database](https://www.backstage.com/magazine/article/backstage-launches-new-talent-database-9350/)
- ModelManagement.com profiles list age, height, eye colour, measurements and the disciplines worked in; the same data drives directory placement, recommendations to professionals and casting invitations. — [ModelManagement.com: improving your model's profile](https://modelmanagement.com/blog/knowledge-base/improving-your-models-profile)
- ModelManagement.com publishes a "How to avoid model scammers" page under a "safety and trust" section. — [ModelManagement.com: how to avoid scammers](https://modelmanagement.com/safety-and-trust/how-to-avoid-scammers)
- Models.com's blue check badge means the page is maintained by the artist/model themselves, their studio or assistant — i.e. it signals who controls the page, not identity verification. — [Models.com help: blue check badge](https://help.models.com/article/19/what-does-the-blue-check-badge-mean-on-an-artists-or-models-page)
- Newer direct-booking model platforms market ID verification and escrow: Bookmodels says every model completes identity and age verification through an onboarding partner; Zodel describes ID-verified models, a platform fee from 5% and a flow of "post job → matched → escrow → payment released 24 hrs after completion" (both are self-descriptions). — [Bookmodels about](https://www.bookmodels.com/about); [Zodel: what is Zodel](https://zodel.com/spotlight/?p=13882)
- ModelMayhem: between 2006 and 2011 two men posing as talent scouts used the site to lure women to fake auditions where they were assaulted; the plaintiff alleged the owner (Internet Brands) knew of the scheme and did not warn users; the Ninth Circuit held Section 230 did not bar a failure-to-warn claim (it did not rule on the merits). — [Doe v. Internet Brands, 9th Cir. (Justia)](https://law.justia.com/cases/federal/appellate-courts/ca9/12-56638/12-56638-2014-09-17.html); [Eric Goldman blog on the 2016 ruling](https://blog.ericgoldman.org/archives/2016/05/section-230-baffles-9th-circuit-again-doe-14-v-modelmayhem.htm)
- Model Alliance: scam agencies typically ask aspiring models for upfront payments; under New York's Fashion Workers Act clients must allow a model to bring an agent or chaperone on set. — [Model Alliance: modeling scams](https://www.modelalliance.org/modeling-scams)
- Backstage's model safety advice includes agreeing comfort level and boundaries with the team before any shoot. — [Backstage: 4 key safety tips for models](https://www.backstage.com/magazine/article/key-safety-tips-for-models-73505/)
- Practitioner guides recommend researching the photographer and the rest of the team, asking other models for references, sending a trusted contact the details of any ride, keeping remote-location shoots for people already known, and signing a model release that protects both sides. — [DIY Photography: safety tips every model and photographer should know](https://www.diyphotography.net/these-are-the-safety-tips-that-every-model-and-photographer-should-know/)
- A model release for commercial use should state where the images may be used (website, social, prints, billboards), for what purpose, and how the model is compensated; editorial-only use generally does not need one. — [Format: guide to photo release forms](https://format.com/magazine/photo-release-forms)
- Urban Company (home-service safety analogue): in-app SOS button, 24x7 partner helpline, women-only safety helpline through SOS, safety training at onboarding and a Trust and Safety desk — as stated by the company; the same article carries workers' accounts of slow helpline response. — [The Quint on Urban Company](https://www.thequint.com/jobs/urban-company-insta-maids-help-domestic-workers-in-15-minutes-women-safety-minimum-wages-dignity-labour-latest)

### Inferences

- The ModelMayhem litigation makes "we knew and did not warn" the liability pattern to design against: a marketplace that learns of a dangerous account needs a path to suspend it and notify people who had contact with it.
- A reproducible safety stack for shoots with models, none of which needs payments: (1) human or queue review of every casting/job post before it is public, with a visible "chưa duyệt" state; (2) required structured fields — pay (or explicit "unpaid/TFP"), location type (studio/public/private address), who else will be on set, usage of images; (3) contact details hidden until both sides accept; (4) a "chaperone welcome" toggle on the job post and a share-booking-details-with-a-trusted-contact action; (5) in-chat reporting and blocking; (6) an SOS/helpline entry point on the booking screen for the shoot day.
- Because identity verification and 18+ are already universal on the target marketplace, the badge should state what was checked (ID + age), unlike Models.com's badge that only signals page ownership.
- Comp-card fields worth structuring for search, per Backstage/ModelManagement: height, measurements, hair colour, eye colour, age range, disciplines/specialties, skills, location.

### Gaps

- ModelManagement.com's actual verification of clients/professionals, its badges, message rules and pricing could not be read (site returned 403); only the existence of its safety page and profile-field guidance is confirmed.
- No platform was found that ships a built-in model release / usage-rights form inside the booking flow; release guidance comes from photography publications, not platform features.
- No "public-first-contact" or "first meeting in a public place" rule was found as an enforced platform feature — only as advice from unions and blogs.
- Backstage's exact application status labels (e.g. viewed / shortlisted) were not confirmed.
- StarNow- and Casting Networks-specific safety mechanisms were not retrieved. A widely quoted Model Alliance statistic (29.7% of models reporting inappropriate touching at a shoot) appeared in search extracts but its source page was not confirmed, so it is not cited above.
- The final outcome of the ModelMayhem case after remand was not checked.

## 6. Crew/team building (one booker hiring several pros, project pages, call sheets, shared chat, collaboration credits)

### Takeaway

No established platform was found that lets one booker assemble photographer + makeup artist + model + studio in a single project with shared chat and a generated call sheet — this is an open niche, served today by single-role marketplaces plus separate call-sheet templates. Collaboration credits, by contrast, are well proven: Contra (2025) and Behance both link a portfolio piece to every contributor's profile.

### Cited Findings

- Contra "Project Collaborators" (announced 15 May 2025): in the project editor a "Collaborators" field lets the owner search and select other members, or invite non-members; tagged people must confirm; collaborators appear alongside the owner on the project and, after confirming, the project also appears on their profile; projects with confirmed collaborators get more exposure. — [Contra: Introducing Project Collaborators](https://contra.com/blog/project-collaborators); [Contra help: build and optimize projects](https://help.contra.com/en/articles/9322393-how-to-build-and-optimize-your-projects-on-contra)
- Behance distinguishes co-owners from credits: adding a co-owner shows the project on both profiles (co-owners must be Behance members); a credit only displays in the project info and does not add the project to the credited person's profile; people not on Behance can be invited by email. — [Behance help: co-owning and crediting](https://help.behance.net/hc/en-us/articles/204483494-Guide-Co-owning-And-Crediting)
- The Dots built its network on an "IMDB-like credit list": members share projects and credit everyone involved (the founder's example is a magazine issue crediting editor, writers, stylists, photographers and producers). — [TechCrunch on The Dots](https://techcrunch.com/?p=1577790); [Freelance Corner interview with the founder](https://freelancecorner.co.uk/pip-jamieson-the-dots-national-freelancers-day/)
- Staff Me Up profiles "Highlight Relevant Credits"; its Enterprise plans give hiring teams shared applicant review, shortlisting, lists and notes, reference checking, and one-click availability checks on people who previously worked for the company. — [Staff Me Up: which plan is right for me](https://support.staffmeup.com/en/articles/11721473); [Staff Me Up Enterprise](https://staffmeup.com/enterprise/)
- "Crews Now" (App Store app) lists bookable categories including photographers, lighting/grip, hair and makeup artists, stylists and talent/models, with the crew member notified of a confirmed location, date and time slot. — [Crews Now on the App Store](https://apps.apple.com/au/app/crews-now/id1458721611)
- "Pro Photo Shoot" (App Store app) is a casting/booking app for models, photographers, makeup artists and stylists that pitches booking a replacement in minutes when someone does not show up. — [Pro Photo Shoot on the App Store](https://apps.apple.com/app/id962058900)
- Call sheets are handled by separate template tools: Milanote offers a photoshoot call-sheet template for organising talent and crew; Storyflow's template includes hair-and-makeup start times and model call times with the agency number beside them. — [Milanote: photoshoot call sheet](https://milanote.com/guide/photoshoot-call-sheet); [Storyflow: photoshoot call sheet](https://storyflow.so/photoshoot-call-sheet)
- Peerspace bundles extra people/equipment onto a studio booking through host add-ons bought at checkout. — [Peerspace add-ons press release (2019)](https://prnewswire.com/news-releases/peerspace-launches-add-ons-allowing-hosts-to-add-unique-services-equipment-and-more-to-listings-300975777.html)
- Fresha's group appointments (several clients, aligned timings, auto-assigned staff, single checkout) are the nearest multi-party booking primitive in beauty software. — [Fresha scheduling features](https://www.fresha.com/en-GB/for-business/features/scheduling)

### Inferences

- A "shoot project" object is a differentiator rather than table stakes: one date/time/location, role slots (makeup artist, model, studio), a booking request per slot against each provider's calendar, one group chat, and an auto-generated call sheet (call time per role, address, contacts) — the last piece being exactly what Milanote/Storyflow templates do by hand.
- "Book a replacement when someone drops out" (Pro Photo Shoot's pitch) is a natural extension: when one slot's request is declined or expires, suggest available alternatives for the same slot.
- For credits, Contra's confirm-before-display rule is the safer of the two models (Behance credits need no acceptance); confirmed credits can power a "Đã làm việc cùng" strip on profiles and double as a trust signal for models vetting a photographer.
- Staff Me Up's "check availability of people who worked for you before" suggests a "my crew" list: past collaborators with one-tap availability check for a date.

### Gaps

- The Dots' operating status in 2025-2026 could not be confirmed; all retrieved coverage is from 2014–2019.
- Crews Now and Pro Photo Shoot were found only as App Store listings; their activity level, coverage and whether they are still maintained were not verified.
- No evidence was found of multi-vendor carts, shared project chat or auto-generated call sheets on Backstage, Mandy, ProductionHUB, Fiverr or Upwork. ProductionHUB's and Mandy's crew-hiring features were only seen via third-party comparison pages.
- Instagram collab-post behaviour (the de facto credit mechanism for photographer/makeup artist/model) was not retrieved.

## 7. Reviews and reputation (verified reviews, photo reviews, replies, two-way reviews, badges/levels, first clients for new providers)

### Takeaway

Booking-gated reviews are standard in beauty (only a completed appointment can review), and freelance marketplaces add published, numeric level ladders. The best "new provider" device found is an explicit, time-limited "new" badge rather than hiding the lack of reviews.

### Cited Findings

- Booksy: "only clients who have booked and completed a service through Booksy can leave a review"; reviewers can edit a review for up to 30 days and delete it at any time. — [Booksy: how Booksy reviews work](https://biz.booksy.com/blog/how-booksy-reviews-work)
- Booksy lets clients filter reviews by rating or by staff member and sort newest/oldest (Dec 2025). — [Booksy What's new](https://biz.booksy.com/whats-new/booksy-in-chatgpt)
- StyleSeat states that reviews can only be submitted once an appointment has been completed (company reply on Trustpilot — weak source). — [StyleSeat on Trustpilot](https://nz.trustpilot.com/review/styleseat.com?page=4)
- GlossGenius sends automated review prompts with receipts and integrates Google reviews (Gold plan). — [GlossGenius pricing](https://glossgenius.com/pricing)
- Fresha sells a "Google Rating Boost" add-on per location. — [Fresha pricing](https://fresha.com/pricing)
- Fiverr level ladder (official): Level 1 = 5 completed orders, 3 unique clients, $400+ earnings, success score 5+, 80% response rate, 4.4+ rating; Level 2 = 20 orders, 10 unique clients, $2,000+, success score 7+, 90% response rate, 4.6+; Top Rated = 40 orders, 20 unique clients, $10,000+, success score 9+, 90% response rate, 4.7+, plus a manual evaluation. — [Fiverr help: Achieving levels](https://help.fiverr.com/hc/en-us/articles/360010560118-Achieving-levels); [Fiverr levels page](https://www.fiverr.com/cp/freelancers-levels-ratings)
- Fiverr re-checks eligibility daily and gives a 30-day grace period when a metric drops below the minimum; Top Rated requires review by an evaluation team. — [Fiverr help: Top Rated sellers](https://help.fiverr.com/hc/en-us/articles/15140188560913-Top-Rated-Sellers)
- Upwork "Rising Talent" is for newer freelancers without a Job Success Score yet and is replaced by the score once there is enough history; "Top Rated" needs a 90%+ Job Success Score, $1,000+ in 12-month earnings, a first project more than 90 days old, Rising Talent status or 90%+ JSS for at least 13 of the last 16 weeks, a 100% complete profile and up-to-date availability. — [Upwork help: Top Rated and Rising Talent](https://support.upwork.com/hc/en-us/articles/211063568-Top-Rated-and-Rising-Talent); [Upwork: how to get the Rising Talent badge](https://www.upwork.com/resources/how-to-get-rising-talent-badge)
- WeddingWire: a "New to WeddingWire" badge for vendors with a storefront under three months old; a "Highly recommended" badge for the top 20% most recommended paid vendors in a region and category. — [WeddingWire Storefront Badges](https://vendorsupport.weddingwire.com/hc/en-us/articles/15301159953940-Storefront-Badges)
- The Knot's "Best of Weddings" award reportedly requires at least seven reviews with an average of 4.5+ each year (third-party source). — [ReviewTrackers on The Knot reviews](https://www.reviewtrackers.com/blog/theknot-reviews/)
- ModelManagement.com holds a Trustpilot TrustScore of about 4/5 over roughly 1,750–1,780 reviews and replies to 97% of negative reviews. — [Trustpilot: ModelManagement.com](https://www.trustpilot.com/review/modelmanagement.com?page=2)
- Contra and Behance let confirmed collaborators/co-owners appear on each other's work, which functions as peer endorsement outside the review system. — [Contra: Introducing Project Collaborators](https://contra.com/blog/project-collaborators); [Behance help: co-owning and crediting](https://help.behance.net/hc/en-us/articles/204483494-Guide-Co-owning-And-Crediting)

### Inferences

- A published ladder with explicit thresholds (Fiverr) converts well to a booking marketplace: completed bookings, unique customers, response rate within 24h, average rating — with a grace period before demotion so one bad month does not strip a badge.
- "Mới tham gia" (WeddingWire's under-3-months badge) plus Upwork's "Rising Talent" give new providers a positive label and a reason for customers to try them, instead of showing "0 đánh giá".
- A short edit window (Booksy's 30 days) lets disputes cool down without allowing indefinite rewriting.
- Since crews are hired by photographers, two-way reviews between providers (photographer ↔ model/makeup artist) are a logical extension, but no platform evidence was found for the mechanics.

### Gaps

- Fresha's and Treatwell's own review-eligibility rules were not found (only Trustpilot's generic "Verified" note, which is Trustpilot's policy).
- No evidence retrieved on photo reviews, provider reply UI, or two-way (provider-rates-client) reviews on any of these platforms.
- Thumbtack's current official Top Pro thresholds were not confirmed (forum sources only).
- No independent data on how new providers actually win first clients; only the badge mechanisms above.

## 8. Subscription/pricing models and what professionals complain about

### Takeaway

The dominant model is a flat monthly subscription (roughly $20–$56 for a solo pro) plus an optional "new client" commission of 20–40% on the first marketplace booking — and that commission, along with client-facing booking fees and hard-to-cancel auto-renewals, is what professionals complain about most. A flat subscription with no lead commission and no client fee is exactly the positioning GlossGenius markets against StyleSeat.

### Cited Findings

- StyleSeat: $35/month; card processing 2.5–2.6% + $0.30; "New Client Connection" takes 30% of a new client's first appointment, capped at $50, optional; "Smart Pricing" takes 5.5% of the service price, capped at $16.50, optional; custom website $10/month; clients pay a $2.35 booking fee. — [StyleSeat: how much does StyleSeat cost](https://www.styleseat.com/blog/how-much-does-styleseat-cost/)
- StyleSeat complaints: Trustpilot reviewers (2025) say the new-client charge left them with very little pay and that the $50 cap is excessive compared with getting clients through an Instagram boost; StyleSeat's March 2026 reply to one review acknowledged fees "can feel significant". — [Trustpilot: StyleSeat](https://nl.trustpilot.com/review/styleseat.com)
- Review aggregators summarise StyleSeat as having fees users consider high for both professionals and clients; a competitor write-up reports Capterra at 3.9/5 with fees and customer service as the top complaints (competitor source). — [GetApp: StyleSeat](https://www.getapp.com/all-software/a/styleseat/); [Pabau: StyleSeat review](https://pabau.com/blog/styleseat-review/)
- A makeup-artist review states clients are tipping less because of StyleSeat's booking fees. — [Capterra: StyleSeat reviews](https://capterra.com/p/176521/StyleSeat/reviews/)
- GlossGenius markets itself as charging no commission on new clients and no client booking fees (vendor marketing); plans are Standard $28/$24, Gold $56/$48, Platinum $168/$148 per month (monthly/annual billing). — [GlossGenius vs StyleSeat](https://glossgenius.com/versus/styleseat); [GlossGenius pricing](https://glossgenius.com/pricing)
- Booksy: one plan, $29.99/month + $20/month per additional user; Boost is 30% of a Boost client's first visit (US). — [Booksy pricing](https://biz.booksy.com/en-us/pricing-plans)
- Fresha pivoted in 2025 from a free product to subscriptions; a competitor page reports about $19.95/month for solo users and $14.95 per bookable team member. — [StyleSeat: Fresha vs StyleSeat (competitor page)](https://www.styleseat.com/join/fresha-vs-styleseat)
- Fresha's pricing page as served on 17/11/2026 showed VND prices: Independent ₫156,000/month, Team ₫104,000 per team member/month, 7-day trial; a "one-time fee" applies to new marketplace clients while returning clients are never charged; many capabilities are paid add-ons (AI Concierge ₫600,000/location, Insights ₫95,000 per bookable team member, Client Loyalty ₫475,000/location, Google Rating Boost ₫145,000/location, Smart Website ₫250,000). Prices are geo-localised and should be re-checked. — [Fresha pricing](https://fresha.com/pricing)
- Fresha's new-client marketplace fee is reported as a 20% one-time commission with a $6 minimum (UK minimum reported as £4). — [Fresha pricing](https://fresha.com/pricing); [Pabau: Fresha pricing (competitor)](https://pabau.com/blog/fresha-pricing/)
- Fresha complaint: a Capterra reviewer was charged 20% for clients they had found themselves because those clients searched the business name on the marketplace; another review is titled around the new-client fee feeling unfair. — [Capterra: Fresha reviews](https://www.capterra.com/p/142138/Fresha/reviews/)
- Treatwell: a competitor page (Oct 2025) says it charges a mandatory 35% commission on new-client bookings; 2025 reviewers describe "rather big commissions on first booking" and complain that the new-customer fee was applied to regulars who had not booked within a certain period; one salon owner called its no-show policy protective of Treatwell's margin, not salons. — [Booksy vs Treatwell (competitor page)](https://biz.booksy.com/en-gb/comparison/treatwell-compariso); [Capterra: Treatwell reviews](https://capterra.com/p/181827/Treatwell/reviews/)
- Vagaro: third-party guides put the single-calendar plan at about $30/month (a $23.99 six-month promo also cited) and say text marketing, forms and integrations are paid add-ons; Square's own comparison page cites different figures, so pricing is unconfirmed. — [Koalendar: Vagaro pricing](https://koalendar.com/blog/vagaro-pricing); [Square vs Vagaro (competitor page)](https://squareup.com/au/en/compare/square-vs-vagaro)
- Square Appointments has Free, Plus and Premium tiers; waitlist, processing time and no-show fees sit in the paid tiers. — [Square Appointments pricing](https://square.com/us/en/appointments/pricing)
- Fiverr takes a flat 20% from sellers, including on tips, and sellers in its own community forum call it too much. — [Fiverr community forum: "20% in 2026 is too much"](https://community.fiverr.com/public/forum/boards/freelancer-lounge-sry/posts/20-in-2026-is-too-much-actually-it-always-was-tggaq268qe)
- Upwork moved in May 2025 from a flat 10% freelancer fee to a per-contract rate between 0% and 15%; proposals cost "Connects" ($0.15 each; Basic includes 10 per month, Freelancer Plus 100 for a monthly fee); critics report spending up to 50 Connects ($7.50) on one application. — [GigRadar: Upwork fees](https://gigradar.io/blog/upwork-fees); [Upwork: is Upwork free](https://www.upwork.com/resources/is-upwork-free); [Medium: Upwork's nickel-and-dime fees](https://medium.com/ontherun-agency/upworks-nickel-and-dime-fees-a-racket-ruining-freelancing-977ee6534524)
- Staff Me Up: employers post free; crew pay $19.99/month (or $149.99/year) for unlimited applications; the free tier allows 5 applications. — [Staff Me Up: which plan is right for me](https://support.staffmeup.com/en/articles/11721473)
- ProductionHUB charges employers from US$75 for a basic job listing, while Staff Me Up and Mandy are free to post on (third-party comparison). — [Betterteam: ProductionHUB](https://www.betterteam.com/productionhub)
- Ownership/status: Backstage acquired StarNow and The Mandy Network in February 2021, and Cast & Crew agreed to acquire Backstage in 2022; the three run as separate brands under one owner. — [TA Associates announcement](https://www.ta.com/news/backstage-announces-acquisitions-of-starnow-and-mandy-network/); [MediaPost: Cast & Crew acquires Backstage](https://www.mediapost.com/publications/article/371281/cast-crew-acquires-backstage-holdings.html)
- Backstage complaints: Trustpilot TrustScore between 1.5 and 2 out of 5 (89–94 reviews depending on snapshot); the recurring theme is auto-renewal — charges after members believed they had cancelled, renewals not flagged, a cancellation process that is hard to complete; Backstage's replies say auto-renewal was not turned off before the renewal date. — [Trustpilot: Backstage](https://uk.trustpilot.com/review/www.backstage.com)
- Mandy: applying to jobs requires a paid membership; monthly subscriptions are not refundable; current prices are shown only during registration (older reviews cite $7.95/month). — [Backstage help: Mandy subscription benefits](https://help.backstage.com/en/articles/12633159-mandy-subscriptions-benefits); [SideHusl: Mandy Network review](https://sidehusl.com/mandy-network/)
- Casting Networks moved talent to Free / Essential / Premium tiers; a January 2025 petition ("Stop Casting Networks Price Gouging") cites Premium at $25.99/month or $259.90/year and objects that it is the only way to upload multiple photos; a later article describes boycott threats after subscriptions were proposed for agents and managers in October 2025. — [Casting Networks: Essential memberships Q&A](https://www.castingnetworks.com/casting-networks-answers-talents-questions-about-essential-memberships/); [Change.org petition](https://www.change.org/p/stop-casting-networks-price-gouging); [Up-To-Date Actor on the backlash](https://uptodateactor.com/blog/casting-networks-under-fire-what-the-subscription-backlash-means-for-actors)
- ModelManagement.com complaints on Trustpilot centre on billing: paying with "no work at all", no refund option even if the service was unused, unexpected charges; positive reviews cite getting a shoot within a month of going premium. — [Trustpilot: ModelManagement.com](https://www.trustpilot.com/review/modelmanagement.com?page=2)
- Snappr is reported to add a 15% service fee for pay-as-you-go customers (third-party review; Snappr's own page lists an all-inclusive hourly rate). — [FlowHunt: Snappr review](https://flowhunt.io/ai-companies/snappr-review); [Snappr pricing](https://www.snappr.com/photography-pricing)

### Inferences

- The three complaint clusters map to three design rules for a subscription-funded marketplace: (1) never charge commission on a client the provider brought themselves — attribution disputes (Fresha's "they searched my name") are the most bitter; (2) no surprise client-side fees; (3) renewal must be announced in advance and cancellable in one step — auto-renewal is the top grievance on Backstage/Mandy/ModelManagement.
- Paywalling basic profile capability (Casting Networks: multiple photos only on Premium; Mandy: applying requires payment) triggers organised backlash; paid tiers that add reach or analytics (Staff Me Up's "Promote Your Applications", "Job Analytics") draw less anger.
- Fresha's 2025 move from free to subscription plus add-ons shows the direction of travel: core scheduling becomes a subscription, with AI/analytics/loyalty sold separately.
- A flat monthly fee with zero commission and no client fee is a marketable advantage in itself (GlossGenius builds a comparison page on it).

### Gaps

- No Reddit threads were retrieved; app-store review text was not sampled. Complaint evidence is Trustpilot, Capterra, forums and one petition.
- Many price points come from competitor comparison pages or third-party guides (Fresha's USD prices, Treatwell's 35%, Vagaro) and conflict across sources; none was verified against a logged-in pricing screen.
- Whether the Casting Networks agent/manager subscription was ultimately dropped is unclear (no official statement found).
- ModelManagement.com's current premium price and auto-renewal terms were not found. Urban Company's commission/partner-fee model and partner complaints were not researched beyond the safety article.
- Shut-down/pivot status not confirmed for: The Dots, Ubooker, Swipecast, "The Glam App", Crews Now, Pro Photo Shoot. Note also that Urban (urban.co, UK wellness-at-home) is a different company from Urban Company (India/Asia).
