# PNet URL reference

## Search

```
GET https://www.pnet.co.za/jobs/<keyword-slug>/in-<place-slug>
GET https://www.pnet.co.za/jobs/<keyword-slug>/in-<place-slug>?ag=age_7
```

`age_1` and `age_7` are the date facets linked from the result page (`action=facet_selected;age;age_7`). `robots.txt` (`User-agent: *`) has `Disallow: /jobs/*?*` and only allows `/jobs/*?q=*`. The age parameter is outside that allow. Personal use only.

Cards are `<a data-testid="job-item-title" href="https://www.pnet.co.za/jobs--…--<id>-inline.html">` plus `data-at="job-item-company-name"`, `job-item-location`, `job-item-timeago` (`<time>`), and `jobcard-content`.

The result list reports `searchResultsTotalJobCount` in an escaped JSON payload. A count above zero with no parsed cards is `PARSE_FAILED`. A count of zero is `empty`.

A live `medical scientist` / Cape Town page returned HTTP 200 via Python urllib (about 1.1 MB) and included a Cape Town "Regulatory Affairs Scientist & QPPV" card. The same URL hung with curl `--http1.1` and with Node `https.get` (0 bytes, timeout).

## Detail

```
GET https://www.pnet.co.za/jobs--<slug>--<id>-inline.html
```

Description, title, and employer come from the `JobPosting` JSON-LD block.

## Transport

`python3` urllib GET. User-agent `Mozilla/5.0 (compatible; pnet-search-cli/1.0)`.
