---
title: "When does GRPO beat SFT? Adaptive reward design for multimodal RL post-training"
description: "How partial credit and adaptive penalties change the precision–recall trade-off in multi-label classification."
last_modified_at: 2026-12-28 03:36:32 +0000
show_twitter_description: true
author:
  name: Guangyu Yang
  url: https://bruceyg.github.io/
paper_id: atpo
tags: [AI Safety, Post-training]
---

Should you spend your next training run on more supervised fine-tuning (SFT) or switch to reinforcement learning (RL)? If we’d only tried exact match, I’d have picked more supervised training.

That might sound odd given that we gained **19 Jaccard points** from RL.

We were training Qwen2.5-VL-7B to identify all the safety categories that apply to a video. After one epoch of SFT, it scored 44.33 out of 100 on SafeWatch-Bench-Real. We took that checkpoint and trained it with [Group Relative Policy Optimization](https://arxiv.org/abs/2402.03300) (GRPO), rewarding the model for getting the set of labels exactly right. Its score went up to 63.36.

What if we’d just carried on with SFT for another two epochs? **67.93**.

With an adaptive reward, GRPO reached **75.44**. But the result I find most interesting is what happened when we tried a simpler fix. Giving partial credit was enough to beat the longer SFT run on Qwen2.5-VL. On Qwen3-VL it wasn’t even close.

In our [NeurIPS 2026 paper](https://arxiv.org/abs/2610.02019), we studied GRPO reward design for multi-label classification with vision-language models (VLMs). Our method, **Adaptive Tversky Policy Optimization (ATPO)**, adjusts the penalties for false positives and false negatives as the model learns. That lets us steer the precision–recall trade-off during training, even when we want higher precision for one category and higher recall for another.

## What does exact match miss in GRPO?

In [one of our test videos](https://arxiv.org/html/2610.02019v1#A9), someone points a gun at a shop employee during a robbery. The reference labels are **Illegal** and **Violence**. Our model trained with a fixed Tversky reward picked up on the theft and returned only **Illegal**. The model trained with ATPO’s global controller caught both.

Now suppose a third answer said the video was safe. If you had to choose between that answer and the one that caught the robbery, which would you want to reinforce?

Exact match gives both zero.

In our runs, the model generated eight responses to each prompt. GRPO uses differences in their rewards to decide which responses to reinforce. We allocated 90% of the reward to the labels and 10% to the response format. If all eight answers miss the exact label set and get the same format score, the group has zero reward variance. As far as the reward is concerned, any one of those answers is as good as the next.

That’s a slightly awkward situation for reinforcement learning with verifiable rewards (RLVR). We can check every answer perfectly well and still end up with a reward too sparse to tell us which one to prefer.

We could use the Jaccard score itself as the reward. Count the labels shared by the prediction and the reference, then divide by the number of distinct labels in either set. Predicting only **Illegal** earns ½. Predicting no unsafe categories earns 0.

Now imagine the model gets both labels right and adds two that don’t belong. That’s 2/4, also ½.

Would F1 help? Back in 2019, [Pengcheng Yang and colleagues](https://aclanthology.org/P19-1518/) used F1 as an RL reward for assigning labels to news articles. Try it on the two predictions that tied on Jaccard and you get ⅔ either way.

We’ve resolved one tie and uncovered another. **Is missing the violent threat as bad as raising two false alarms?**

## Was partial credit enough to beat SFT?

We trained both VLMs on 11,036 videos from SafeWatch-Bench. For each model, all the RL runs started from the same one-epoch SFT checkpoint. We then ran three epochs of RL. The longer SFT baseline had three epochs of supervised training in total.

| Training method | Qwen2.5-VL-7B · Real | Qwen3-VL-8B · Real | Qwen2.5-VL-7B · GenAI |
|---|---:|---:|---:|
| SFT, 1 epoch | 44.33 | 64.70 | 66.34 |
| SFT, 3 epochs | 67.93 | 74.14 | 62.32 |
| GRPO, exact match | 63.36 | 59.95 | 62.23 |
| GRPO, fixed Tversky (Jaccard) | 70.09 | 67.32 | 69.12 |
| ATPO-G, one global controller | **75.44** | **75.50** | **74.29** |
| ATPO-C, one controller per category | 75.15 | 74.63 | 73.35 |

*Mean Jaccard on real and AI-generated videos from SafeWatch-Bench, scaled to 100. Higher is better. See [Table 2](https://arxiv.org/html/2610.02019v1#S4.T2) and [Table 6](https://arxiv.org/html/2610.02019v1#A6) in the paper.*

We didn’t match compute between SFT and RL. The fixed Tversky run also read labels from the full response, while ATPO read only the final answer. So I wouldn’t attribute the whole gap between those runs to the controller. The [implementation notes](https://github.com/BruceYg/ATPO/blob/main/docs/controller.md) cover scoring and checkpoint selection.

On real videos, fixed partial credit put GRPO **2.16 points ahead** of extended SFT on Qwen2.5-VL and **6.82 points behind** on Qwen3-VL. ATPO-G finished ahead on both, by 7.51 and 1.36 points respectively.

That last 1.36-point win is quite specific to the metric. On Qwen3-VL, extended SFT still beat ATPO-G on both micro-F1 and macro-F1.

The result that held up particularly well on Qwen2.5-VL was the comparison with a fixed reward. ATPO-G gained **5.35 Jaccard points on real videos and 5.17 on AI-generated videos** over fixed Tversky. The two extra epochs of SFT, meanwhile, actually cost us four points on the AI-generated split.

## Can we steer precision and recall with fixed penalties?

We’re hardly the first to wonder how much credit a partially correct answer deserves. In a recent study on [multimodal reward design](https://arxiv.org/abs/2601.00215), Sharif and colleagues tried giving the model partial credit for answering four or six when the correct answer was five. [STAR-R1](https://arxiv.org/abs/2505.15804) goes a little further. If a model correctly identifies which object changed and which attribute changed, it still earns some credit even if it gets the new value wrong. [V-Rubrics](https://arxiv.org/abs/2608.25580) breaks down reference answers into individual claims that can be checked separately.

In our robbery example, we know exactly which parts of the answer are correct. What I’m less sure about is how much each mistake should cost. And even if I pick sensible penalties at the start of training, should I keep them fixed as the model gets better?

The [Tversky index](https://arxiv.org/html/2610.02019v1#S3.SS2) lets us put different weights on the two mistakes in the robbery example. For a clip with at least one reference label, the score is

**correct labels / (correct labels + α × extra labels + β × missed labels)**
{: .equation}

Set both weights to 1 and you get Jaccard. Increase β and the answer that missed **Violence** looks worse. Increase α and the answer with two false alarms looks worse. If you’ve worked on image segmentation, you may recognise the same idea from the [Tversky loss](https://arxiv.org/abs/1706.05721).

Suppose we care about recall and give a missed label five times the weight of an extra one. How many misses do we end up with?

On SafeWatch-Bench-Real, we got **1.58 misses per false alarm**. With the weights reversed, we got **0.80**. The ordering went the opposite way to what we wanted.

We’d set the cost of each mistake. What we wanted to control was how often the model made it.

## How ATPO adapts the reward during training

With the **Adaptive Tversky Reward (ATR)**, we specify a target ratio of false negatives to false positives (FN/FP). Say we’re aiming for one miss per two false alarms. That’s a target of 0.5.

After scoring each batch, we update moving averages of the two error counts. If their ratio is above 0.5, we increase the penalty for misses and reduce the penalty for false alarms. If it’s below 0.5, we do the reverse. The new weights apply to the next batch, so all eight answers to a prompt are still judged by the same rule.

We trained a separate Qwen2.5-VL-7B model for each global target. Here’s what ATPO-G achieved on the test set.

| Target FN/FP | Observed FN/FP | Precision | Recall |
|---:|---:|---:|---:|
| 0.2 | 0.31 | 66.33% | 86.55% |
| 0.5 | 0.76 | 76.18% | 80.71% |
| 1 | 0.84 | 75.74% | 78.81% |
| 2 | 1.40 | 75.72% | 69.05% |
| 5 | 1.75 | 78.56% | 67.62% |

*Micro-averaged precision and recall on SafeWatch-Bench-Real. [Table 3](https://arxiv.org/html/2610.02019v1#S4.T3) also reports the fixed-weight runs.*

The observed error ratio moved in the intended direction at every step. I’d be careful with that last row, though. Ask for five misses per false alarm and you get 1.75. Precision also dips slightly in the middle of the sweep. I’d use the target to steer training, then choose a checkpoint based on the precision and recall I actually see on held-out data.

## Could we just tune a decision threshold?

I’d try that first if I already had a trained model. It’s much cheaper.

In [Appendix K](https://arxiv.org/html/2610.02019v1#A11), we took the fixed Tversky model and used the probabilities it assigned to `true` and `false` for each category. We kept those scores fixed and varied a single decision threshold across all six categories.

Across the five thresholds reported in the paper, precision ranged from 72.26% to 72.43%. Recall stayed at 73.58%. ATPO-G trained with a target of 0.5 reached **76.18% precision and 80.71% recall**.

None of those five settings matched it on either metric. I’d still be curious to see how far we could get by calibrating a separate threshold for each category.

## What does higher recall cost for a single category?

A moderation team might be especially wary of falsely flagging misinformation while wanting to catch as much extreme content as possible. A single global ratio can hide what happens to both categories.

With ATPO-C we can give each category its own target. We compared a model trained with all six targets set to 1 against another trained with 5 for **Misinformation**, 0.2 for **Extreme** and 1 for the remaining four.

| Category | Precision, uniform → adjusted targets | Recall, uniform → adjusted targets |
|---|---:|---:|
| Misinformation | 55.28% → **70.41%** | 66.67% → 67.65% |
| Extreme | 80.31% → 31.77% | 79.07% → **94.57%** |

*Two separately trained ATPO-C checkpoints on SafeWatch-Bench-Real. [Table 4](https://arxiv.org/html/2610.02019v1#S4.T4).*

Both priority metrics improved. Now imagine you’re the person who has to review every clip flagged as Extreme.

There are [129 clips labelled Extreme](https://arxiv.org/html/2610.02019v1#A3) in the test set. Working backwards from the rounded figures above, the first model caught about 102 of them and flagged 127 clips in total. The second caught 122 and flagged 384.

That works out to **20 more correct detections and roughly 237 more false alarms**. Would you take that trade?

## Where else would I try adaptive rewards?

I’d try information extraction. Suppose you’re extracting names from news articles to help a researcher build a shortlist of people to look up. They might happily delete a few extra names. A name the model missed is much harder for them to spot.

I also work on retrieval for question answering, so naturally I wondered whether we could use the same reward to select passages.

Suppose every question has two relevant passages and the retriever has to return exactly two. Each irrelevant passage it returns displaces a relevant one. False positives and false negatives are always equal. Even a terrible retriever can give you a perfectly balanced error ratio.

I’d let the model decide how many passages to send to the reader. Then we could ask how much irrelevant context we’re willing to include to avoid losing a useful piece of evidence. We haven’t tested either application in the paper.

## What I’d check before the next GRPO run

I’d take a few groups of eight answers and hide the reward column. For each group, I’d pick the answer I’d most like the model to produce again. Then I’d put the scores back. Did my answer win? If it tied, what else did I just agree to reward equally?

I’d also look at the groups where none of the answers contains a single correct label. On a clip with a non-empty reference set, every one of those answers still gets zero label reward under Tversky, however we set the weights. If most of my groups looked like that, I’d work on the starting checkpoint first.

And I’d keep the longer SFT run. Without it, I’d be telling you how much we gained from exact-match GRPO.

---

**Paper**  
[Controllable Multi-label Video Safety Detection via Adaptive Tversky Policy Optimization](https://arxiv.org/abs/2610.02019)  
Guangyu Yang et al. · NeurIPS 2026

[Project page and demos](https://bruceyg.github.io/ATPO-project-page/) · [Training code](https://github.com/BruceYg/ATPO) · [Model checkpoints](https://huggingface.co/collections/BruceYg/atpo) · [BibTeX](https://github.com/BruceYg/ATPO#citation)
