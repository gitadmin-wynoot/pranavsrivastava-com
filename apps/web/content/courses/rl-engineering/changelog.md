# Changelog — Reinforcement Learning Engineering

## 1.0.0 — 2026-12-26

- Initial release: 13 modules, from one robot on a grid to RLHF and GRPO.
- Interactives (all simulations really run, seeded, and the maths is tested in `apps/web/tests/rl-engine.test.mjs`): drive-it-yourself grid, four-dock bandit with ε-greedy and UCB averaged over 150 runs, discount dial, value iteration sweep by sweep, TD update calculator, a Q-learning agent that trains in the browser, table-size explosion, replay buffer batches, REINFORCE with and without a baseline over ten seeds, PPO clip explorer, reward design lab, truncation bug, learning-curve doctor, seed spread, the KL leash (exact optimum), a GRPO group, an RL fit guide and a course quiz.
- Python examples run as written: plain Python for the tabular modules; PyTorch, Gymnasium and Stable-Baselines3 for DQN, REINFORCE, PPO and the custom environment.
- Cross-linked from Machine Learning Fundamentals and Large Language Models.
