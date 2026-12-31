title: Building a product with AI
summary: What to build when everyone has the same models, how to test the answers, what one use costs, and what a person should still check.
topic: building
level: founder
order: 5
next: unit-economics, customer-data-law
keywords: LLM, artificial intelligence, evaluation, hallucination, tokens, agent
---
> [!short]
> - Your advantage is not the model. It is the task, the data, and the place in the customer's day
> - Collect a hundred real examples with right answers before you improve anything
> - Know what one use costs you, and who checks when it is wrong

## What is yours, when the model is everyone's?

Anyone can call the same models through an API. So ask what a rival could not copy in a weekend.

- **You know the task in detail.** What a customs agent needs on line 14, and why the usual answer is wrong in Kochi.
- **You sit where the work happens.** Inside the billing screen, the WhatsApp chat, the hospital's own system.
- **You have examples nobody else has.** Every correction by a customer makes yours better.
- **You take responsibility for the result.** "The filing is correct, or we repair it at our cost" is worth more than "powered by AI".

If your product is a text box in front of a model, the maker of the model will offer the same next year. If it finishes a job from beginning to end, you have a business.

## Test before you improve

Language models are convincing even when they are wrong. Three good demos prove nothing.

1. **Collect** a hundred real cases, including the messy ones: bad scans, mixed languages, missing pages
2. **Write down** the right answer for each, with someone who knows the subject
3. **Run** all of them after every change and count
4. **Look** at the wrong ones by hand. They fall into groups, and each group has its own cure

> [!example] Reading supplier invoices
> First run: 81 of 100 correct. The 19 mistakes were not random: 9 came from photos taken at an angle, 6 from invoices in Tamil, 4 were real confusions. Straightening the photos and adding Tamil examples brought it to 94. A better model alone would have hidden the pattern.

Keep these hundred cases. They are your safety net when a model is updated or you switch to a cheaper one.

## Decide who checks

Ask what happens when the answer is wrong.

| If it is wrong | Then |
|---|---|
| Slightly annoying, easy to see | Let it run, with a way to correct it |
| Costs money or time | Show how sure you are, and let a person approve |
| Affects health, law, credit, safety or a job | A qualified person decides. The software prepares |

Say openly that AI is involved. Show the source beside the answer whenever you can: people trust what they can check.

## What one use costs

Every answer costs you something, unlike classic software. Work it out early.

> [!example]
> One invoice needs two model calls, about ₹0.60 together. Storage and the rest: ₹0.10. A person checks one invoice in ten and spends a minute on it, which costs ₹4, so ₹0.40 per invoice. Together **₹1.10**.
>
> If you charge ₹2 per invoice, 90 paise are left. If a customer pays a flat ₹1,000 a month and sends 2,000 invoices, you **lose** ₹1,200 on them.

Ways to bring it down: a smaller model for easy cases, shorter instructions, remembering answers you have already given, fewer pages per call. Prices of models have been falling, but don't build a plan on that alone.

## Rules to respect in India

- **Personal data:** sending customers' data to a model provider means that provider works for you. You need a contract, a reason and a notice. See [customer data](g:customer-data-law).
- **What the provider may do with your data:** read the terms and switch off training on your inputs where you can.
- **Regulated fields:** health, lending, insurance, investment advice and law have their own rules. An AI feature doesn't exempt you.

> [!india] Computing power
> The government's IndiaAI programme offers startups graphics processors at reduced rates through [compute.indiaai.gov.in](https://compute.indiaai.gov.in/). You need DPIIT recognition and some proof of progress. Look at the portal for the current conditions and prices.

> [!do]
> Collect twenty real cases today and write the right answers next to them. Run them through what you have. Count the mistakes and give each kind a name. That list is your plan for the next two weeks.
