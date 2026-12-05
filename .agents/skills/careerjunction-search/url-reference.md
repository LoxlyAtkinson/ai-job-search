# CareerJunction URL reference

`robots.txt`: `User-agent: *` / `Allow: /`, plus `Disallow` on `/myprofile/applied-jobs` and `/myprofile/EditProfile`.

## Search

```
GET https://www.careerjunction.co.za/jobs/results?keywords=<text>&location=<id>&PerPage=<n>
```

The form is `method=get` `action=jobs/results` with `keywords` and `location`.

Area ids read from the form (not a complete atlas; unknown names error):

| Name | Id |
|---|---|
| Western Cape | 16149 |
| Cape Town / Cape Town Region | 16464 |
| Gauteng | 2747 |
| Johannesburg Region | 5108 |
| Pretoria Region | 10860 |
| KwaZulu-Natal | 13131 |
| Durban Region | 13431 |
| Eastern Cape | 2 |
| Work From Home | 100000 |

Cards use `class="module job-result"`, `a jobId="…" href="…aspx"`, `h3` company, `li.location`, `li.updated-time` (`Posted 02 Dec 2026`), `li.position`.

Empty copy: `No jobs were found to match your criteria.`

Live checks: `keywords=medical+scientist&location=16464` (Cape Town Region) was that empty sentence. `keywords=scientist&location=16149` (Western Cape) returned cards, including a Data Scientist in Stellenbosch posted 15 Nov 2026 and later November/December dates.

There is no `page=` link. `PerPage=50` and `PerPage=100` are linked; this CLI caps at 50.

## Detail

```
GET https://www.careerjunction.co.za/<slug>-job-<id>.aspx
```

Description block: `class="job-details-description"`. A tracking pixel in that block is `display:none` and is dropped before the text is emitted.
