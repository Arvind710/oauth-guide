# Hands-on: Microsoft Entra app registration

Status: blocked before an app could be created · Tested 2026-12-05 · ID M1

**Setup.**
- A personal Microsoft account (outlook.com), signed in by a person.
- Driven by an agent in the browser.

**Never done:** creating an Azure subscription, entering card details, or joining any programme. Nothing was created, so there was nothing to clean up.

## What happened

| Step | Result |
|---|---|
| Entra admin center → App registrations | Redirected to the work-or-school sign-in (`/organizations`) |
| Sign in with a personal account | The portal loads, then repeatedly shows "Interaction required" with AADSTS16000 ([M1](#m1)) |
| App registrations list | Banner: "The ability to create applications outside of a directory has been deprecated. You can get a new directory by joining the M365 Developer Program or signing up for Azure." |
| New registration | Unreachable: the recurring dialog covers it |

## Findings

Screenshots are cropped; account names, emails, avatars and IDs are covered.

<a id="m1"></a>**M1 · A personal Microsoft account cannot register an OAuth app.**
- **The error:** AADSTS16000, saying the account from identity provider 'live.com' "does not exist in tenant 'Microsoft Services'… needs to be added as an external user in the tenant first".
- **What it means:** the developer needs a directory (tenant) first. That can come from a work or school account, the Microsoft 365 Developer Program, or an Azure sign-up. Azure sign-up typically asks for a card; that is reported, not tested.
- **Why it matters:** the error is opaque, and only a banner, partly hidden behind the dialog, explains it. This is a "Start now" prerequisite that comes before publisher verification and admin consent.

![M1: A personal Microsoft account cannot register an OAuth app](../screenshots/m1.png)

## Not tested

Registration inside a real tenant, publisher verification and the admin-consent screen. They are sourced only ([S8, S9](../sources.md)), plus developer reports [DR9 and DR10](../developer-reports.md).
