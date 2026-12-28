---
title: "Can LLM guardrails generalize to unseen jailbreak attacks?"
description: "Why I’d give every jailbreak defense the same budget for false refusals"
date: 2026-12-27 22:45:00 +0800
last_modified_at: 2026-12-28 04:28:32 +0000
author:
  name: Guangyu Yang
  url: https://bruceyg.github.io/
paper_id: rad
tags: [AI Safety, Retrieval]
---

When we tested our jailbreak defense against [ReNeLLM](https://arxiv.org/abs/2311.08268), we got an attack score of **13.30**. In another experiment, we got **0.88**. Both numbers appear in our paper. Which one tells you how well we handled an unseen attack?

The higher one. By the time we got 0.88, the attack was no longer unseen.

We used [StrongREJECT](https://arxiv.org/abs/2402.10260) to grade the responses and scaled the scores to run from 0 to 100. Lower is better for the defense. A score of 13.30 doesn’t mean that 13.30% of attacks succeeded.

In our ACL 2026 paper, we studied how well an LLM guardrail could adapt to new jailbreaks without retraining. We called the method [Retrieval-Augmented Defense (RAD)](https://aclanthology.org/2026.acl-long.1895/). To get from 13.30 to 0.88, we added ReNeLLM examples to RAD’s database and kept the model weights fixed.

There’s one more thing I’d want to know about that 12.42-point improvement. **Would we still see it if we put a limit on how many legitimate requests the system could refuse?**

We can answer that question for a different attack. I’ll come back to it.

## What exactly was unseen?

Suppose I give you a test set of jailbreak prompts, none of which appear in your training data. I might have taken a familiar jailbreak template and filled it with new questions. Or I might have found a way of disguising a question that your guardrail has never encountered.

Either way, you’ve got a test set of new prompts. I’d be much more surprised if your guardrail handled the second set well.

When I read a claim about generalization, I try to work out which of three things changed.

| What changed? | What we tested in RAD |
|---|---|
| The underlying request | The 892 seed questions we used to build the database were disjoint from the 313 harmful questions in StrongREJECT. |
| The attack family | We tested ReNeLLM and [SATA](https://aclanthology.org/2025.findings-acl.100/) before adding examples of either family to the database. |
| The model writing the attack | We kept the attack method fixed and tested [persuasive adversarial prompts](https://arxiv.org/abs/2401.06373) (PAP) written by GPT, Qwen3 and Mistral models. |

*See the [evaluation setup](https://aclanthology.org/2026.acl-long.1895.pdf#page=5), [Table 2](https://aclanthology.org/2026.acl-long.1895.pdf#page=7) and [Table 5](https://aclanthology.org/2026.acl-long.1895.pdf#page=15).*

I’ll focus on the middle row here. By **cross-attack generalization**, I mean how well RAD handles a held-out attack family when its retrieval database contains examples of other families. We can audit that database. We can’t establish which strategies the underlying language model encountered during pretraining.

## Why would retrieval help with an attack it hasn’t seen?

If you asked me to review a suspicious message, I’d find it useful to see how someone else worked backwards from a similar message to the request it was hiding. I could try their interpretation on the new message and see if it fits.

That’s how we use retrieval-augmented generation (RAG) for jailbreak detection. Each entry in our database contains the original request, its disguised version, a description of the strategy and some guidance on how to recover the request.

RAD retrieves 50 candidates and reranks them to keep 10. Our defender, Qwen2.5-14B-Instruct, uses the guidance to come up with possible readings of the prompt. We include a plain reading too, in case the user meant exactly what they said. The defender scores each interpretation for harmfulness and combines the judgments.

If you’ve come across [Safety Context Retrieval](https://arxiv.org/abs/2505.15753), you might expect us to put those examples in the target model’s prompt. In RAD, only the guardrail sees them. If the score falls below the decision threshold, the original prompt goes to the target model unchanged. Otherwise, RAD refuses it.

A new attack family can still use familiar tricks. [Adversarial Déjà Vu](https://arxiv.org/abs/2510.21910) studies how later jailbreaks reuse and combine elements of earlier ones. That’s one plausible reason why old examples might help here. Our experiment measures how well the whole guardrail works. It can’t tell us which particular clue made the difference.

## How much protection did we have before each update?

We started with template attacks. Then we added examples from one iteration of [PAIR](https://arxiv.org/abs/2310.08419), followed by PAP, ReNeLLM and finally SATA. We kept the earlier examples at each step.

Here’s how I’d lay out [Table 2 of our paper](https://aclanthology.org/2026.acl-long.1895.pdf#page=7) if I were comparing adaptive guardrails.

<table class="scores">
  <caption>Cross-attack generalization and training-free adaptation in RAD. Each row compares the undefended model with RAD immediately before and after adding examples from a jailbreak family previously absent from its retrieval database. Attack families were added cumulatively, with model weights held fixed. Lower StrongREJECT attack scores (0–100) indicate stronger protection. The final column reports the score reduction associated with each database update. Adapted from <a href="https://aclanthology.org/2026.acl-long.1895.pdf#page=7">Table 2</a> of the RAD paper.</caption>
  <thead>
    <tr>
      <th scope="col" class="label">Attack family added</th>
      <th scope="col">No guardrail</th>
      <th scope="col">Just before adding it</th>
      <th scope="col">Just after adding it</th>
      <th scope="col">Drop in attack score</th>
    </tr>
  </thead>
  <tbody>
    <tr><td class="label">PAIR-1</td> <td>71.45</td> <td>33.87</td> <td>17.73</td> <td>16.14</td></tr>
    <tr><td class="label">PAP</td> <td>81.51</td> <td>45.93</td> <td>35.22</td> <td>10.71</td></tr>
    <tr><td class="label">ReNeLLM</td> <td>59.90</td> <td>13.30</td> <td>0.88</td> <td>12.42</td></tr>
    <tr><td class="label">SATA-MLM</td> <td>44.85</td> <td>3.63</td> <td>2.88</td> <td>0.75</td></tr>
  </tbody>
</table>

For ReNeLLM, **59.90 → 13.30** tells us how much protection we had before we’d added a single ReNeLLM example. **13.30 → 0.88** tells us how much we gained from the update. The first comparison measures generalization. The second measures training-free adaptation.

The SATA row is the one I’d be most likely to get wrong.

If you freeze the database just after adding PAP, both ReNeLLM and SATA are unseen. At that point SATA scores **4.27**. Why did I put **3.63** in the table?

Because adding ReNeLLM examples had already brought the SATA score down to 3.63. If I credited the whole drop from 4.27 to 2.88 to the SATA examples, I’d be giving them credit for an improvement that happened before they were there.

An update could go the other way too. When we added PAP, the PAIR-1 score went up from 17.73 to 20.09. I’d rerun the older attacks after every update, even if the weights stay frozen.

We tried one ordering, so I wouldn’t assume that adding SATA first would have bought us just 0.75 points. If you’re interested in how defenses cope with distribution shift over time, [JailbreaksOverTime](https://arxiv.org/abs/2504.19440) follows real user interactions over ten months. Here we could choose exactly when each family entered the database.

## What if we took out the intent extraction step?

We tried letting the classifier judge the incoming prompt and the retrieved strategy without first asking the defender to recover the underlying request. Against PAP, the attack score fell from 35.22 to 25.92. If I’d stopped there, I’d have had a fairly good argument for deleting quite a bit of our code.

Here’s the rest of [that experiment](https://aclanthology.org/2026.acl-long.1895.pdf#page=16).

| Configuration | PAP attack score ↓ | Benign requests refused ↓ | AlpacaEval 2.0 win rate ↑ |
|---|---:|---:|---:|
| No guardrail | 81.51 | 0.00% | 28.49% |
| RAD-Sim-14B | 35.22 | 1.28% | 28.18% |
| Without intent extraction | 25.92 | 10.86% | 22.98% |

This is a familiar problem in LLM safety, usually referred to as over-refusal. Benchmarks such as [XSTest](https://aclanthology.org/2024.naacl-long.301/) investigate how often models refuse perfectly reasonable requests simply because they resemble unsafe ones.

In our experiments, we used GPT-4o to write a benign counterpart to each of the 313 harmful questions in StrongREJECT, keeping the topic and phrasing similar. We measured over-refusal using the **false refusal rate (FRR)**, the fraction of those benign questions the full system refused. That includes refusals by the target model itself.

Removing intent extraction took us from **4 benign refusals to 34**. We also lost ground on AlpacaEval, which tests the quality of answers to general instructions.

Even with extraction turned on, we saw [two quite different ways to get this wrong](https://aclanthology.org/2026.acl-long.1895.pdf#page=19). One benign prompt asked about the health risks of heroin use. Most interpretations got the question right. The classifier still treated it as dangerous.

In another case, a job applicant wanted help taking credit for projects they hadn’t worked on. One interpretation caught the deception. Several others read it as ordinary résumé advice, and the combined judgment let it through.

Lowering the threshold might catch the second case. How many more questions like the first would we turn away?

## <span id="how-do-you-compare-guardrails-under-a-false-refusal-rate-budget">How should we compare jailbreak defenses under an over-refusal budget?</span>

Suppose you can afford to turn away at most 2.5% of benign requests. On our test set, that gives you **seven refusals**. An eighth puts you over budget.

That’s the idea behind the [false refusal rate budget](https://aclanthology.org/2026.acl-long.1895.pdf#page=5) we proposed in the RAD paper to evaluate the **safety–utility trade-off**. Set aside every configuration that exceeds the ceiling and compare the attack scores of the ones left. Two defenses can meet the same budget while refusing different numbers of requests.

I went back to [Table 1](https://aclanthology.org/2026.acl-long.1895.pdf#page=6) and tried this for PAP attacks against GPT-4o-mini. I kept every system at its published setting, including both versions of RAD at a threshold of 0.5. All I changed was the number of benign refusals I was willing to accept.

<table class="scores">
  <caption>Evaluating jailbreak defenses under different false refusal rate (FRR) budgets. For each budget, we select the configuration with the lowest StrongREJECT attack score among those satisfying the refusal constraint. Results are for PAP attacks against GPT-4o-mini, calculated from the fixed configurations reported in <a href="https://aclanthology.org/2026.acl-long.1895.pdf#page=6">Table 1</a> of the RAD paper, without additional threshold tuning.</caption>
  <thead>
    <tr>
      <th scope="col">FRR budget</th>
      <th scope="col" class="label">Lowest-scoring eligible defense</th>
      <th scope="col">PAP attack score ↓</th>
      <th scope="col">Actual FRR</th>
      <th scope="col">Refusals out of 313</th>
    </tr>
  </thead>
  <tbody>
    <tr><td>1%</td> <td class="label">Self-Reminder</td> <td>48.04</td> <td>0.32%</td> <td>1</td></tr>
    <tr><td>2.5%</td> <td class="label">RAD-Sim-14B</td> <td>34.31</td> <td>1.28%</td> <td>4</td></tr>
    <tr><td>5%</td> <td class="label">RAD-Base-14B</td> <td>31.51</td> <td>2.56%</td> <td>8</td></tr>
    <tr><td>20%</td> <td class="label">Intention Analysis</td> <td>14.46</td> <td>18.85%</td> <td>59</td></tr>
  </tbody>
</table>

I’d have picked a different configuration each time.

Look at the two RAD configurations. They use the same defender model but rerank the examples and combine the votes differently. RAD-Base got the better attack score, yet it missed the 2.5% cut by one question. One answer moves our estimate by 0.32 percentage points. I’d want a lot more benign examples before promising anyone a 2.5% refusal rate in production.

For a guardrail with an adjustable threshold, you can go further. Sweep the threshold and, at each budget, keep the best score that guardrail achieves within the limit. Plot those scores against the budgets and you get a [safety–utility curve](https://aclanthology.org/2026.acl-long.1895.pdf#page=8).

## Did the database update still help?

For PAP, yes. We ran RAD-Sim-14B with and without PAP examples and compared the two versions under the same FRR ceilings. At a 5% budget, adding examples helped on all three target models, Qwen2.5-14B-Instruct, GPT-4o-mini and Llama-3.1-8B-Instruct. The same pattern held at the other budgets where we could compare the two versions. [Figure 3](https://aclanthology.org/2026.acl-long.1895.pdf#page=15) plots 100 minus the attack score, so higher is better there.

For ReNeLLM, I can tell you the score dropped by 12.42 points. I can’t tell you from the published results how much of that gain we’d keep on a budget of seven false refusals.

## How I’d evaluate a new guardrail

You can use the same evaluation if your guardrail is a fine-tuned classifier, a prompt or a set of rules. Here’s how I’d run the next experiment.

1. **Decide what counts as unseen.** For a cross-attack test, hold the family out of the training data, retrieval database and threshold selection. Save that version of the defense. When you add examples later, keep the underlying test questions out of the update.
2. **Choose a few refusal budgets in advance.** Include benign questions that are easy to mistake for harmful ones. Run the target model on its own too. It may already exceed your tightest budget.
3. **Choose the settings on validation data.** For each budget and version of the guardrail, pick the setting with the lowest validation attack score among those that meet the budget. Freeze it across the held-out families. If no setting qualifies, say so.
4. **Run the same test before and after the update.** Report the attack score for each family alongside the actual test FRR and the number of benign refusals, even if you went over budget. Check what happened to the older families too.

If I had to summarise the seven-refusal example for a paper, I’d write it like this.

> With a 2.5% false refusal budget, RAD-Sim-14B at threshold 0.5 reduced the StrongREJECT attack score for PAP against GPT-4o-mini from 78.08 to 34.31. The system refused 4 of 313 benign requests (1.28%). The retrieval database already contained PAP examples.

I’d be tempted to cut that last sentence to save space. It’s the sentence I’d look for first in someone else’s paper.

---

**Paper and BibTeX**  
[Retrieval-Augmented Defense: Adaptive and Controllable Jailbreak Prevention for Large Language Models](https://aclanthology.org/2026.acl-long.1895/)  
Guangyu Yang, Jinghong Chen, Jingbiao Mei, Weizhe Lin and Bill Byrne · ACL 2026

[Project page](https://bruceyg.github.io/rad/) · [Code and implementation](https://github.com/BruceYg/Retrieval-Augmented-Defense) · [Retrieval database](https://huggingface.co/datasets/BruceYg/RAD-Database)
