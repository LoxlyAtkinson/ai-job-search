# LinkedIn guest URL reference

Logged-out endpoints. No cookies.

## Search

```
GET https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search
```

| Param | Meaning |
|---|---|
| `keywords` | Query |
| `location` | Place string. Default `Western Cape, South Africa` |
| `f_TPR` | `r` + seconds, from `--jobage` |
| `start` | Offset, 10 per page |

HTML cards use `data-entity-urn="urn:li:jobPosting:<id>"`, `base-search-card__title`, `base-search-card__subtitle`, `job-search-card__location`, and `<time datetime>`.

The empty guest body JobSpy records is `<!DOCTYPE html>` followed by an empty comment. That is outcome `empty`. Any other card-less body is `PARSE_FAILED`. A login wall (`authwall`) is `BLOCKED`.

A live check with an honest CLI user-agent for `medical scientist` in Cape Town returned HTTP 200 and guest cards (regulatory, medical, and laboratory titles in Cape Town / the Western Cape).

## Detail

```
GET https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/<id>
```

Closed roles render `closed-job__flavor` or "No longer accepting applications" in the top card. `isActive` is false only when that banner is present.

## Attribution

Guest endpoint from [JobSpy](https://github.com/speedyapply/JobSpy) `jobspy/linkedin` (MIT). Card parsing follows community-portals `portals/global/linkedin-search`.
