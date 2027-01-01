---

title: Security and privacy
description: What Burn sends, what it keeps, and what it can't protect you from.
---

## What leaves your computer

| When                                                 | What goes where                                                         |
| ---------------------------------------------------- | ----------------------------------------------------------------------- |
| You open a case                                      | Nothing                                                                 |
| You press Read, or run `burn fetch` or `burn verify` | Your endpoint sees which addresses, transactions and blocks you ask for |
| An agent works on the case                           | Whoever runs its model sees what it reads, your notes included          |

Burn has no account, no telemetry and no server of its own. It doesn't check for updates.

> [!warning] **Your provider can see who you are looking into.** The addresses you read say what you are working on, and your API key says who you are. If that matters in your case, use an endpoint you trust or run your own node.

## Where things are kept

| Thing                             | Where                                                          |
| --------------------------------- | -------------------------------------------------------------- |
| Your case                         | In its folder, on your computer                                |
| Your RPC URL, in the desktop app  | In Windows' own password store. **Forget** removes it          |
| Your RPC URL, on the command line | Nowhere                                                        |
| Answers that can't change         | In the local cache, under `burn` in your system's cache folder |
| Your layout                       | In the app's own storage                                       |

The cache shows which transactions you have read. Delete the folder if you don't want it there.

## Opening someone else's case

A case is data, and Burn treats it as such. Notes can't run scripts, links inside a case can't lead outside its folder, and HTML in a note is shown as text. An agent is told which text came from strangers.

Still, a case can be wrong or made to mislead. Run [`burn verify`](/docs/verify/) before you rely on it.

## What Burn can't do for you

- It can't tell who holds a wallet.
- It can't know about a transfer that isn't in the case.
- It can't protect a case from someone who can already read your files. Use disk encryption.

## Report a weakness

Tell us on [Discord](https://discord.com/invite/PvnMQ4233V) that you found one, without the details, and we will give you a private way to send them. Please don't open a public issue for something that could harm people using Burn.

## The waitlist on this site

The form sends what you type to Rugburn, which makes Burn, so that we can contact you. This site has no analytics and sets no cookies. Your choice of theme is kept in your browser. The [privacy policy](https://www.rugburn.io/privacy) says the rest.
