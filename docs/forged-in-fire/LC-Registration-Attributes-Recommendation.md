# Three future sign-up questions: technical recommendation

December 27, 2026. **Analysis only. Nothing in this document has been built.**

## Recommendation

Add the three questions later as optional answers in three new, empty-by-default columns. Keep the current question's stored values as they are, and never guess answers for existing members. Keep all three private at first, and show them publicly only if a member ticks a separate box.

Suggested order: release V2.1, decide the points at the end, then build this as its own small release.

## Why the current question isn't enough

Today there is one question, "How are you doing it?", stored as `goal`. It mixes two ideas:

| Stored value | What it tells us |
|---|---|
| `already`, `curious` | Where someone is in their journey |
| `strict`, `lion`, `ketovore`, `animal` | How they eat |

So a ten-year carnivore on the lion diet has to pick one or the other. Nothing records how long they have been carnivore.

## Proposed questions

Wording and choices are drafts for Jason to approve.

| Question | Column | Draft choices (stored value) |
|---|---|---|
| Where are you in your carnivore journey? | `journey` | Living it (`living`), Getting started (`starting`), Coming back to it (`returning`), Curious (`curious`) |
| How do you eat? | `eating_style` | Strict carnivore (`strict`), Lion diet (`lion`), Ketovore (`ketovore`), Animal-based (`animal`), Still working it out (`unsure`) |
| How long have you been carnivore? | `carnivore_since` | A start year, or "Not yet" (left empty) |

For the third question, a start year is better than a range such as "1 to 2 years". A range is wrong a year later; a start year stays right, and the page can turn it into "about 3 years".

## Database

- Three new text or number columns on `cm_participants`, all allowed to be empty. The existing startup code already adds columns this way, so no data has to be moved.
- `goal` stays, unchanged, for as long as anything reads it.
- **Do not copy old answers across without asking.** Before V2.1 the form started on "Strict carnivore", so some of those answers were never really chosen. Show existing members as "not answered".
- Test on the staging database first, and export the live table before release.

## Backward compatibility

- Old members and old open pages keep working, because the new answers are optional.
- **Main risk:** when a member edits a pin, today's code replaces every saved answer. An old open page would not send the new answers and could erase them. The new code must keep the saved answer when one is not sent, and clear it only when the member asks.
- During the change, the server still needs a value for `goal`. Suggested rule: use the eating style if given, otherwise `already` for "Living it" or `curious` for "Curious". For the remaining cases, Jason and the reviewer need to pick a rule, because today the server falls back to "strict".
- If the release is undone, the old code ignores the extra columns. They can stay; nothing has to be deleted.

## API

- **Sending a sign-up:** accept three optional fields and one optional "show these on my pin" tick. Check every answer against a fixed list, and the year against a sensible range. No free text.
- **Public list:** keep every field it returns today. Add the new answers only for members who ticked the box.
- **Totals**, such as "40% have been carnivore for over 5 years": calculate them on the server and hide small groups, for example under 10 people. Never publish made-up or estimated numbers.
- Discord alerts should not include the new answers unless they are public.

## Privacy

- These answers sit beside an approximate location, a join date and often a name or social handle. Together they say more about a person than any one of them alone, most of all in small towns or countries.
- How someone eats can hint at health or belief. Some privacy laws, including those in the EU and UK, give that kind of information extra protection. The questions should not ask about weight, illness, medicine or reasons. **A lawyer should confirm what consent wording is needed**; this document is not legal advice.
- The minimum age stays 16, so collect only what will be used.
- The Privacy Policy and the consent text must change in the same release: what is asked, why, whether it is public, how long it is kept and how to remove it.
- Never share individual answers with partners.
- The open question about how long pins are kept should be settled first.

## Effort

These are estimates, not promises. No paid service is needed.

| Part | Size |
|---|---|
| Database columns, server checks, protected edits, tests | Small to medium |
| Form changes, phone layout, 12 languages | Medium |
| Showing the answers on pins or as totals | Small to medium; can wait |
| Privacy wording and consent | Small to write, plus legal review |
| Testing on the test site, independent review, release | Medium |

Overall it is a smaller project than V2.1. The time will mostly go to decisions, legal and translation review, not coding. Leaving out the public display in the first version is the easiest way to keep it small.

## Alternatives considered

- **Change the choices in the current question.** Rejected: it breaks old values and still mixes two ideas.
- **Put the answers in a separate table.** Tidier for long surveys, but more work than three answers need.
- **Ask on the forum instead.** No site changes, but the answers would not connect to the map and would leave out members who don't use the forum.

## Decisions for Jason

1. The exact questions and choices.
2. Whether answers stay private, appear on the pin if the member agrees, or appear only as totals. Recommended: private first, then totals.
3. Whether the new questions replace "How are you doing it?" on the form. Recommended: yes, so the form grows by two questions and not three.
4. Whether existing members should be invited to add answers with their edit code.
