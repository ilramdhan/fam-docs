# Terms of Service (Syarat & Ketentuan) — FamDocs Instance

> 🌐 **Bahasa Indonesia**: [TERMS.id.md](TERMS.id.md) (versi utama / governing text)

> The Indonesian version is the primary and governing text. This English version is a translation for convenience.

| Field | Value |
|---|---|
| Terms version | `2026-11-30` |
| Effective date | 30 November 2026 |
| Instance domain | [famdocs.ilramdhan.dev](https://famdocs.ilramdhan.dev) |

---

## 1. Parties and scope

1. These terms are an agreement between **you** (the user) and the operator of the instance, Ilham Ramadhan (an individual, Klaten, Jawa Tengah, Indonesia), contact [me@ilramdhan.dev](mailto:me@ilramdhan.dev), instance [famdocs.ilramdhan.dev](https://famdocs.ilramdhan.dev) (the "Operator"), who is also the data controller.
2. These terms govern your use of the **service** run by the Operator at the instance. They do not govern the FamDocs **software**, which is licensed separately under the GNU AGPL-3.0 (section 11).
3. Privacy matters are described in the Privacy Policy ([famdocs.ilramdhan.dev/privacy](https://famdocs.ilramdhan.dev/privacy)), which forms part of these terms.

## 2. Eligibility and access

1. This instance is **invite-only** (registration is closed). The first account becomes the instance owner. To create an account you must be invited by a family owner or admin.
2. You must be at least **18 years old** to hold an account and manage a family. Persons under 18 (including children without their own account) may be recorded in a family vault only by a **guardian** (an owner or admin) who confirms they have authority to do so (see section 4).
3. You must provide accurate information.

## 3. Account security

1. You are responsible for keeping your password, two-factor codes, passkeys, and sessions secure.
2. **Your vault passphrase and recovery key are your responsibility.** The passphrase and recovery key protect your encrypted data. The Operator and the software **cannot recover** them. **If you lose both your vault passphrase and your recovery key, your encrypted data is permanently lost.**
3. Keep your recovery key in a safe place (for example, a printed copy stored offline). Do not share your passphrase or recovery key with anyone, including the Operator.
4. Tell the Operator at [me@ilramdhan.dev](mailto:me@ilramdhan.dev) immediately if you believe your account has been compromised.

## 4. Family roles and shared data

1. Roles in a family are **owner**, **admin**, **editor**, and **viewer**. Owners and admins can invite members, and can remove members (admins cannot remove owners).
2. Only members with the right permissions can read, add, or change documents. Roles are enforced by the service.
3. **Removing a member** stops their access to the service. The vault key is **not rotated automatically**. A removed member may keep copies of any data they already viewed or downloaded, and may be able to decrypt data they already had access to. Owners and admins should remove members only when they accept this.
4. Owners and admins are responsible for the people they add to a family, and for the persons (family members) they record. Recording persons without accounts (for example, children) is only allowed for guardians.

## 5. Acceptable use

You agree to use the service only for lawful purposes. You must **not**:

1. Upload unlawful content, or documents that you are not authorised to hold or manage.
2. Upload documents of people you are not authorised to manage. You may only store documents of people in your own family or of persons for whom you are legally responsible.
3. Upload malware, or use the service to attack other systems or users.
4. Scrape, crawl, or automate access beyond normal use of the interface, or overload the service.
5. Attempt to break, bypass, or test the security of the service, or access data of other families without authorisation. Responsible disclosure is welcome through the channel in section 12.
6. Use the service to send unsolicited messages.

The Operator may suspend or terminate accounts that break these rules.

## 6. Storage and limits

1. Each file may be at most **10 MB**.
2. Each family has a storage quota. This instance uses the default of **1 GB** per family. The Operator may change this limit.
3. Files that exceed the limit are rejected.

## 7. Service availability

1. The service is provided **free of charge**, **"as is"** and **"as available"**. There is **no service-level agreement (SLA)** and no guarantee of uptime, performance, or that reminders will be delivered on time.
2. Reminders are sent on a best-effort basis. **Do not rely on FamDocs as your only reminder system** for important deadlines.
3. The Operator may change, suspend, or discontinue the service. For discontinuation, the Operator will give at least **30 days'** notice by email, and will tell you how to export your data (Settings > Privacy) during that period.

## 8. Backups and export

1. **You are responsible for your own backups.** Use the in-app export to keep copies of your data (a JSON file with metadata and encrypted fields, plus the document files you download and decrypt in the app).
2. The Operator keeps no separate backups for you beyond the database provider's point-in-time restore window (at most 7 days, see the Privacy Policy). Do not rely on it.
3. Keep your recovery key safe (section 3). Without it, a backup of encrypted files may not be usable.

## 9. Termination and account deletion

1. You may stop using the service at any time and delete your account in **Settings > Privacy**, or by contacting [me@ilramdhan.dev](mailto:me@ilramdhan.dev).
2. Deleting an account removes your personal account data and encrypted files, subject to the retention rules in the Privacy Policy. If you are the only owner of a family, the family is deleted as well.
3. The Operator may suspend or terminate your access if you break these terms, with notice where reasonably possible.

## 10. Disclaimer and limitation of liability

1. The service is provided without warranties of any kind, to the maximum extent allowed by law.
2. To the extent permitted by Indonesian law, and without excluding liability for the Operator's intent or gross negligence, the Operator is not liable for indirect, incidental, or consequential losses, loss of data (including loss caused by a lost passphrase or recovery key), missed deadlines or penalties, or loss caused by third-party providers.
3. To the extent permitted by Indonesian law, because the service is free, the Operator's total liability is limited to the amount you paid in the last 12 months, i.e. Rp 0. This limit does not apply to intent, gross negligence, or anything the law does not allow to be excluded.
4. Nothing in these terms limits any non-excludable right you have under UU PDP or other applicable law.

## 11. Open-source software notice

1. FamDocs is free and open-source software licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**. You may obtain, use, copy, modify, and share the software under that license.
2. The AGPL-3.0 licence governs the **software**. These terms govern the **service** run by the Operator. If you run a modified version of the software for other people, you must make your modified source code available to those users under AGPL-3.0.
3. Source code of this instance (as modified by the Operator, if any): [github.com/ilramdhan/fam-docs](https://github.com/ilramdhan/fam-docs). This is provided as the offer required by section 13 of the AGPL-3.0 for users who interact with the software over a network.
4. Where the AGPL-3.0 and these terms conflict on the use of the software, the AGPL-3.0 governs.

## 12. Security reports

If you find a security vulnerability in the FamDocs software, report it privately through the GitHub private vulnerability reporting (*Security > Report a vulnerability*) in the project repository ([github.com/ilramdhan/fam-docs](https://github.com/ilramdhan/fam-docs)). For problems with this instance, contact [me@ilramdhan.dev](mailto:me@ilramdhan.dev). Do not disclose vulnerabilities publicly before they are fixed.

## 13. Governing law and disputes

1. These terms are governed by the laws of the **Republic of Indonesia**.
2. If a dispute arises, the parties will first try to resolve it amicably through **deliberation (musyawarah)** for at least 30 days.
3. If no agreement is reached, the dispute will be submitted to the **Pengadilan Negeri Klaten** (Klaten District Court).
4. These terms are agreed in Bahasa Indonesia. The Indonesian version governs.

## 14. Changes to these terms

The Operator may update these terms. For material changes, the version is increased, the effective date is updated, and you are asked to accept again on your next sign-in. If you do not accept, you should stop using the service and may request export of your data.

## 15. Contact

Questions about these terms: [me@ilramdhan.dev](mailto:me@ilramdhan.dev).

---

*Terms version 2026-11-30, effective 30 November 2026.*
