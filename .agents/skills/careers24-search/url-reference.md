# Careers24 URL reference

## Search

```
GET https://www.careers24.com/jobs/kw-<keyword-slug>/lc-<place-slug>/?sort=dateposted&posted=<1|7|14|30>
```

`posted` matches the "Date Posted" `<select>` values (`1`, `7`, `14`, `30`). The page also embeds `id="NumFound"`.

Cards:

```html
<div class="job-card" data-id="2402890">
  <a href="/jobs/adverts/2402890-registered-nurse-cape-town/"><h2>Registered Nurse</h2></a>
  <li>Cape Town</li>
  <li>Job Type: Permanent</li>
  <li>Posted: 04 Dec 2026</li>
  <img alt="Hire Resolve">
</div>
```

`NumFound` 0, or an `<h1>` that starts with 0, is an empty search. A live `kw-medical-scientist/lc-cape-town` page was HTTP 200 with "0 Medical Scientist Jobs". `kw-laboratory/lc-cape-town` reported `NumFound` 46. `kw-nurse/lc-cape-town` reported 57 and included Gauteng and Eastern Cape cards, which the CLI drops when the place is Cape Town.

curl with the same user-agent received Cloudflare "Sorry, you have been blocked" on one attempt. Bun fetch and Python urllib received 200. The CLI uses Bun fetch.

## Detail

```
GET https://www.careers24.com/jobs/adverts/<id>-<slug>/
```

Full description is under the "Vacancy Details" heading. The JSON-LD `description` is truncated with an ellipsis, so it is not the body.

`robots.txt` names specific bots and `Disallow: /` for that group only. There is no blanket `User-agent: *` rule.
