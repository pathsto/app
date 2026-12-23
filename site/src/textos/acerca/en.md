---
title: How Paths To works
description: What Paths To is, how it's built and how you study with it.
---

Paths To is an open learning project built one path at a time. It used to be called GUFA (Guía Universal de Formación Abierta, Universal Open Learning Guide). The available paths are on the [home page](/en/#carreras).

## How you study

Many classes start with a **decision before reading**: a question from the class where you pick an answer with what you know today, with no grade. The same question comes back in the check after reading, and there you compare. Trying to answer first, even if you get it wrong, helps you notice what matters and remember it. My progress gathers the decisions you haven't compared yet.

Each class is a sequence of steps, always in the same order:

1. **Question first**: you think before reading, with what you already know, and your answer stays written down.
2. **Reading**: a short text of our own.
3. **Resources**: other people's videos or articles, curated, with the exact segment and what they're for.
4. **Practice**: an exercise you do yourself, by hand.
5. **Planted error**: a text or piece of code with a hidden flaw you have to find.
6. **Self-assessment**: questions whose answer you see only after answering.
7. **Submission**: what you write on the site, with your verification report.

A step opens when you finish the previous one. It's not there to hold you back: it's there so you think before seeing the answer.

## Think, don't delegate

The rules: by hand first; if you use AI, it gives you hints, not answers; every result made with an agent comes with its evidence; exercises hide planted errors, and every stage ends with an assessment you do on your own. Someone who can't do the work by hand can't tell when the agent gets it wrong.

## Your data

What you study (the steps you completed, your answers, what you wrote) stays in your browser, on this device, and you see it in [My progress](/en/mi-avance/). To keep going on another device, create a [key](/en/mi-avance/#guardar): your browser encrypts your progress and uploads only the encrypted blob, a chunk of data nobody can read without the key; the key is a link that never reaches the server, so the server can't read it. Anyone with the link can open, change and delete that progress. Without a key, if you clear your browser data, your progress is lost; you can also download it as a file and upload it in another browser. From My progress you can also leave a device or delete what's saved on the server.

## Languages

Each path is written in its original language and translated in its own repository, file by file. If a part isn't translated yet, you see the original with a notice. Your progress is the same in every language.

## The content

Classes are JSON and Markdown files versioned on GitHub, in each path's repository, under the free license that repository states. Stages that serve several paths live in a common stages repository and appear inside every path that uses them: the progress you make in one of them counts in all of them. The app's code is under the MIT license. Anyone can read them, copy them and propose changes: every change goes in through a public pull request that anyone can read and comment on before it goes in.
