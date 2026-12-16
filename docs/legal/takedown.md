# Notice-and-takedown and data protection

> Not legal advice. Draft by the ip-legal-crypto agent; counsel must confirm the operating entity, jurisdiction and DSA/GDPR obligations before launch.

Status: draft v0.1 (2026-12-16). Applies to hosted content, metadata records, links and user contributions.

## 1. Principles
- We act fast and conservatively: a facially valid notice against hosted content leads to **disabling access first, reviewing second**.
- Metadata-only records and links are lower risk but are handled through the same channel.
- Every action is logged (section 4) and the record's rights fields are updated (`hosting_decision`, `determined_by=human:...`, `evidence_url`).

## 2. United States: DMCA section 512

| Step | Requirement | Our target |
|---|---|---|
| Designated agent | Register with the [Copyright Office DMCA Designated Agent Directory](https://www.copyright.gov/dmca-directory/); renew **every 3 years** or the designation lapses (37 C.F.R. 201.38). Publish agent contact on the site ([17 U.S.C. 512(c)(2)](https://www.law.cornell.edu/uscode/text/17/512)) | Before launch; calendar reminder for renewal |
| Notice | Must contain the elements of 512(c)(3): signature, identification of work and material, location (URL), contact, good-faith statement, accuracy statement under penalty of perjury | Web form + email; form enforces the elements |
| Response | Remove or disable access "expeditiously" (512(c)(1)(C)) | Within **2 business days**; within 24 h for clear-cut cases |
| Notify uploader / source | Take reasonable steps to notify the affected user (512(g)(2)(A)) | Same day as removal |
| Counter-notice | Elements in 512(g)(3); forward to complainant; restore **not less than 10 nor more than 14 business days** after receipt unless complainant files suit (512(g)(2)(C)) | Tracked as a timer in the takedown queue |
| Repeat infringers | Adopt and reasonably implement a policy to terminate repeat infringers in appropriate circumstances (512(i)(1)(A)) | 3 valid strikes in 12 months -> account/source contributor terminated; for harvested sources, 3 valid notices -> source re-reviewed, may be downgraded to metadata-only |
| Misrepresentation | Knowingly false notices/counter-notices create liability (512(f)) | Mention on form; no legal advice to senders |

Note: our harvested content is chosen by us, not uploaded by users. Section 512(c) safe harbour covers material stored "at the direction of a user"; it may **not** protect content we select ourselves. Our real protection for harvested content is the licensing gate (content-policy.md). Counsel must assess (open question).

## 3. European Union: Digital Services Act (Regulation (EU) 2022/2065)

[DSA text (EUR-Lex)](https://eur-lex.europa.eu/eli/reg/2022/2065/oj)

| Obligation | Article | Applies to us as |
|---|---|---|
| Single point of contact for authorities and for users | Arts. 11-12 | All intermediaries |
| Legal representative in the EU if we have no EU establishment | Art. 13 | All intermediaries offering services in the EU |
| Terms and conditions describing content moderation | Art. 14 | All intermediaries |
| Transparency reports | Art. 15 | All, except micro/small enterprises (Art. 15(2)) |
| **Notice-and-action mechanism**: easy electronic notices with explanation, exact URL, notifier name/email (except some offences), good-faith statement; confirm receipt; decide "in a timely, diligent, non-arbitrary and objective manner"; tell notifier of the decision | Art. 16 | All hosting services |
| **Statement of reasons** to the affected user/provider when content is removed or restricted | Art. 17 | All hosting services |
| Internal complaint handling, out-of-court dispute settlement, trusted flaggers, misuse measures, DSA Transparency Database submissions | Arts. 20-24 | Online platforms that are **not** micro/small enterprises (Art. 19 exemption) |

Whether we are an "online platform" (disseminating to the public at the request of recipients) depends on whether users can upload/annotate. If v1 has no user uploads we are a hosting service, not a platform. Re-check when user features are added.

**DSA vs DMCA timing**: the DSA sets no fixed deadline. We apply the same 2-business-day target and send an Art. 17 statement of reasons (facts, legal ground or ToS ground, redress options) with each decision.

UK: the Online Safety Act 2023 targets user-to-user/search services; likely out of scope for a no-upload library, but re-check if user features ship. UK copyright notices are handled with the same workflow.

## 4. Workflow and transparency log
1. **Intake**: `/legal/notice` form and `legal@` address (role mailbox, not a person). Required fields per DMCA 512(c)(3) and DSA Art. 16(2). Auto-acknowledge.
2. **Triage** (within 1 business day): valid / incomplete (ask for details) / abusive.
3. **Action**: hosted content -> disable access and set `hosting_decision=metadata_only` pending review; metadata or link -> review on the merits (facts are not removed merely on request, but links to infringing copies are).
4. **Notify** the affected party; send statement of reasons.
5. **Counter-notice / complaint** handling per section 2-3.
6. **Close**: update rights fields, add evidence, feed lessons into status rules (if a rule was wrong, fix it and re-run).

**Transparency log** (public, monthly): date, type (copyright/privacy/other), jurisdiction claimed, item ID, action, time to action, counter-notice outcome. Strip personal data of notifiers. Consider forwarding copies to [Lumen](https://lumendatabase.org/) (redacted). Signed with the project release key (Ed25519) and appended to a hash-chained log so entries cannot be silently edited.

Retention: keep notices and decisions 3 years (DMCA limitation period) unless counsel sets otherwise.

## 5. GDPR basics

[GDPR (Regulation (EU) 2016/679)](https://eur-lex.europa.eu/eli/reg/2016/679/oj); UK GDPR / DPA 2018 mirror it.

### 5.1 Personal data in records (authors, correspondents, people in photos)
- Names of authors in bibliographic records are personal data **if the person is alive**. GDPR does not apply to the deceased (Recital 27), but some member states add protection (e.g. France).
- **Lawful basis**: legitimate interests (Art. 6(1)(f)) in describing the published record, with a documented balancing test; publication data are already public.
- **Archiving / research**: Art. 89 safeguards allow derogations; Art. 14(5)(b) relieves individual notification where disproportionate; Art. 17(3)(d) limits erasure where it would seriously impair archiving or research purposes; Art. 85 lets member states set journalistic/academic exemptions.
- **Special categories** (Art. 9: health, religion, politics, sexuality, ethnicity) in unpublished archives about living or possibly-living persons: **exclude or redact** unless counsel confirms a basis. Default rule: unpublished material about people born in the last 110 years is metadata-only.
- **Data subject requests**: honour access/rectification; erasure and objection (Art. 21) assessed case by case; usually correct or suppress optional fields (e.g. email, affiliation history) while keeping the bibliographic fact.
- Do not ingest author emails, ORCID private fields, or contact details beyond what the record needs.

### 5.2 User data (site, API, accounts)
- Collect the minimum: anonymous reading; API keys tied to an email; no ad-tech trackers by default.
- Privacy notice per Arts. 13-14; lawful bases: contract (accounts/API), legitimate interest (security logs), consent (optional analytics, newsletters).
- Server logs with IP addresses: retain **30 days** max for security, then aggregate.
- Processors (hosting, email, CDN, AI providers used for RAG): Art. 28 data processing agreements; international transfers under the [EU-US Data Privacy Framework](https://www.dataprivacyframework.gov/) or SCCs.
- RAG queries may contain personal data: do not log query text longer than needed; do not send identifiers to third-party models.
- If no EU establishment: appoint an Art. 27 EU representative (and UK representative under UK GDPR).
- Records of processing (Art. 30), breach notification to the supervisory authority within **72 hours** (Art. 33).

## 6. Contacts to publish before launch
- DMCA designated agent (name/role, address, email, phone).
- DSA single point of contact (Art. 12) and EU legal representative if required (Art. 13).
- Data protection contact; Art. 27 representative if required.
