#!/usr/bin/env python3
"""Stand-in for every online service the in-app test (test/e2e.js) touches.

One plain-HTTP server on 127.0.0.1 (port 8766 by default). The app is pointed at it with
CAL_TEST_ONLINE_BASE, CAL_TEST_YT_BASE and CAL_TEST_WEATHER_BASE (see run.sh). Nothing here
reaches the internet. Every request is written to stderr, so a test that fails because a
stand-in is missing shows the path it asked for.

Standard library only, so it runs on any Python 3.8+.
"""
import base64
import hashlib
import io
import json
import zipfile
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

PORT = int(os.environ.get("HARNESS_PORT", "8766"))
FIXTURES = os.environ.get("HARNESS_FIXTURES", "/tmp/e2e")

# ----------------------------------------------------------------- routes

ROUTES_GET = {}
ROUTES_POST = {}


def get(path):
    def deco(fn):
        ROUTES_GET[path] = fn
        return fn
    return deco


def post(path):
    def deco(fn):
        ROUTES_POST[path] = fn
        return fn
    return deco


# ----------------------------------------------------------------- YouTube playlist pages
# The hidden reader window (src-tauri/src/ytlist.rs + ytlist.js) loads {YT_BASE}/playlist?list=…
# and then POSTs /youtubei/v1/browse with a continuation token, exactly as on youtube.com.

PAGE = 100  # songs per page, as on the real site
LISTS = {
    # name: (songs, id prefix, title, seconds per follow-up page)
    "PLlongplaylist0123456789": (400, "w", "Long song", 0.05),
    "PLdecoyplaylist0123456789": (400, "w", "Long song", 0.05),
    "PLslowplaylist0123456789": (400, "w", "Long song", 1.3),
    # "Find in this playlist" (2.8): read slowly, so the box can be tried mid-read, with a few
    # titles that differ only in case and accents
    "PLfindplaylist0123456789": (400, "f", "Track", 1.0),
}
SPECIAL_TITLES = {"PLfindplaylist0123456789": {9: "CAFE racer", 249: "Café del Mar (Remix)", 399: "The last one"}}
STUCK = {"PLstuckplaylist012345678"}


def vid(prefix, n):
    return prefix + str(n).zfill(10)


def songs(name, start):
    total, prefix, title, _ = LISTS[name]
    special = SPECIAL_TITLES.get(name, {})
    items = [
        {"playlistVideoRenderer": {"videoId": vid(prefix, n), "title": {"runs": [{"text": special.get(n, f"{title} {n + 1}")}]}}}
        for n in range(start, min(total, start + PAGE))
    ]
    if start + PAGE < total:
        token = base64.urlsafe_b64encode(f"{name}:{start + PAGE}".encode()).decode()
        items.append({"continuationItemRenderer": {"continuationEndpoint": {"continuationCommand": {"token": token}}}})
    return items


def playlist_page(name):
    if name in STUCK:
        # a cookie question with no playlist behind it: the reader must say so, not hang
        return "<!doctype html><html><head><title>Before you continue to YouTube</title></head><body><button>Accept all</button></body></html>"
    if name not in LISTS:
        # any other list (the short ones the player checks use): a slow page with no playlist in
        # it, so the whole-list read is still running while those checks look at the player
        time.sleep(4)
        return "<!doctype html><html><head><title>YouTube</title></head><body><p>Nothing to read here.</p></body></html>"
    else:
        data = {"contents": {"twoColumnBrowseResultsRenderer": {"tabs": [{"tabRenderer": {"content": {"playlistVideoListRenderer": {"contents": songs(name, 0)}}}}]}}}
        if name.startswith("PLdecoy"):
            # another "continue" link after the list, belonging to something else (2.7 test 3)
            data["secondaryContents"] = {"shelf": [{"other": {"continuationCommand": {"token": "decoy-token"}}}]}
    return (
        "<!doctype html><html><head><title>Playlist - YouTube</title></head><body>"
        f"<script>var ytInitialData = {json.dumps(data)};</script></body></html>"
    )


def browse(body):
    token = (body or {}).get("continuation", "")
    try:
        name, start = base64.urlsafe_b64decode(token.encode()).decode().split(":")
        start = int(start)
    except Exception:
        return {"responseContext": {}, "trackingParams": "x"}  # the decoy: an answer with no songs
    if name not in LISTS:
        return {"responseContext": {}}
    time.sleep(LISTS[name][3])
    return {"onResponseReceivedActions": [{"appendContinuationItemsAction": {"continuationItems": songs(name, start)}}]}


# ----------------------------------------------------------------- the online library
# One answer per source, whatever the words (the checks look for these exact titles). The
# exceptions are named: "failme" makes arXiv fail, and NASA ADS insists on its Bearer token.

EPMC = [
    {"id": "39000001", "source": "MED", "title": "Bacterial growth curves in mixed cultures.", "authorString": "Monod J, Lag P.", "pubYear": "2024",
     "doi": "10.1/a", "journalInfo": {"journal": {"title": "Journal of Microbial Methods"}},
     "abstractText": "Lag phase shortens when cultures are pre-warmed. We model growth in mixed cultures.",
     "fullTextUrlList": {"fullTextUrl": [{"availabilityCode": "OA", "documentStyle": "pdf", "url": "https://europepmc.org/articles/PMC1/pdf"},
                                         {"availabilityCode": "OA", "documentStyle": "html", "url": "https://europepmc.org/article/PMC/PMC1"}]}},
    {"id": "39000002", "source": "MED", "title": "Quorum sensing in soil", "authorString": "Bassler B.", "pubYear": "2026", "doi": "10.1/b",
     "journalTitle": "Soil Biology", "abstractText": "Signals between soil bacteria.",
     "fullTextUrlList": {"fullTextUrl": [{"availabilityCode": "F", "documentStyle": "html", "url": "https://soil.example/quorum"}]}},
    {"id": "39000003", "source": "MED", "title": "Antibiotic tolerance <script>bad()</script> in biofilms", "authorString": "Costerton W.", "pubYear": "2021",
     "doi": "10.1/c", "journalInfo": {"journal": {"title": "Paywall Letters"}}, "abstractText": "Biofilms tolerate antibiotics.",
     "fullTextUrlList": {"fullTextUrl": [{"availabilityCode": "S", "documentStyle": "html", "url": "https://paywall.example/c"}]}},
    {"id": "39000004", "source": "MED", "title": "A record without links", "authorString": "Nobody N.", "pubYear": "2020",
     "journalTitle": "Old Notes", "abstractText": ""},
]

ARXIV = """<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">
<title>arXiv stand-in</title>
<entry>
<id>http://arxiv.org/abs/2612.01234v1</id>
<published>2026-12-01T10:00:00Z</published>
<title>Modelling growth &amp; lag in silico</title>
<summary>A model of bacterial growth with a lag phase.</summary>
<author><name>Ada Model</name></author>
<link href="http://arxiv.org/abs/2612.01234v1" rel="alternate" type="text/html"/>
<link title="pdf" href="http://arxiv.org/pdf/2612.01234v1" rel="related" type="application/pdf"/>
<arxiv:primary_category term="q-bio.PE"/>
</entry>
</feed>"""

GUTENBERG = {"count": 1, "results": [{"id": 84, "title": "Frankenstein", "authors": [{"name": "Shelley, Mary Wollstonecraft"}],
                                      "summaries": ["A scientist makes a creature."], "copyright": False,
                                      "formats": {"text/plain; charset=us-ascii": "https://www.gutenberg.org/ebooks/84.txt.utf-8", "text/html": "https://www.gutenberg.org/ebooks/84.html.images"}}]}

PUBMED_SUMMARY = {"result": {"uids": ["1001", "1002"],
    "1001": {"uid": "1001", "title": "Phage therapy revisited.", "authors": [{"name": "Twort F"}], "pubdate": "2019 Mar", "fulljournalname": "The Lancet Infectious Diseases",
             "source": "Lancet Infect Dis", "articleids": [{"idtype": "pubmed", "value": "1001"}, {"idtype": "pmc", "value": "PMC1001"}, {"idtype": "doi", "value": "10.2/p1"}]},
    "1002": {"uid": "1002", "title": "Paywalled PubMed record.", "authors": [{"name": "Hankin E"}], "pubdate": "2022", "fulljournalname": "Journal of Closed Access",
             "articleids": [{"idtype": "pubmed", "value": "1002"}, {"idtype": "doi", "value": "10.2/p2"}]}}}

CROSSREF = {"status": "ok", "message": {"items": [{"DOI": "10.5555/crossref-work", "title": ["A Crossref work"], "author": [{"given": "Ada", "family": "Lovelace"}],
                                                   "issued": {"date-parts": [[2025, 3]]}, "container-title": ["Journal of Things"], "abstract": "<jats:p>About things.</jats:p>"}]}}

DOAJ = {"results": [{"id": "doaj1", "bibjson": {"title": "An open-access article", "year": "2023", "author": [{"name": "Open Author"}], "journal": {"title": "Open Journal"},
                                               "identifier": [{"type": "doi", "id": "10.3/open"}], "link": [{"type": "fulltext", "url": "https://open.example/article"}], "abstract": "Free to read."}}]}

OPENLIBRARY = {"docs": [{"key": "/works/OL1W", "title": "On the Origin of Species", "author_name": ["Charles Darwin"], "first_publish_year": 1859,
                         "ia": ["originofspecies00darw"], "public_scan_b": True, "has_fulltext": True},
                        {"key": "/works/OL2W", "title": "A catalogue record", "author_name": ["Some Author"], "first_publish_year": 1990, "has_fulltext": False}]}

INSPIRE = {"hits": {"hits": [{"id": "7001", "metadata": {"control_number": 7001, "titles": [{"title": "Dark matter at the LHC"}], "authors": [{"full_name": "Higgs, Peter"}],
                                                         "arxiv_eprints": [{"value": "2601.00001"}], "earliest_date": "2026-01-02", "abstracts": [{"value": "Searches for dark matter."}]}}]}}

ADS = {"response": {"docs": [{"bibcode": "2026ApJ...900....1H", "title": ["A black hole census"], "author": ["Hawking, S."], "year": "2026", "pub": "The Astrophysical Journal",
                              "abstract": "Counting black holes.", "doi": ["10.4/bh"]}]}}

MDN = {"documents": [{"mdn_url": "/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map", "title": "Array.prototype.map()", "summary": "Creates a new array from the results of a function."}]}

STACKEXCHANGE = {"items": [{"question_id": 501, "title": "Luau type checking", "link": "https://stackoverflow.com/questions/501/luau-type-checking", "answer_count": 2,
                            "score": 7, "tags": ["luau", "roblox"], "is_answered": True, "creation_date": 1735689600, "owner": {"display_name": "dev"}}]}

DEVFORUM = {"topics": [{"id": 9001, "title": "How do I use RemoteEvents?", "slug": "how-do-i-use-remoteevents", "created_at": "2025-06-01T00:00:00Z"}],
            "posts": [{"topic_id": 9001, "blurb": "Fire them from the client and listen on the server.", "username": "builder"}]}

UNPAYWALL = {"doi": "10.5555/crossref-work", "is_oa": True,
             "best_oa_location": {"url_for_pdf": "https://repository.example/crossref-work.pdf", "url_for_landing_page": "https://repository.example/crossref-work"}}


def pdf_bytes(pages=("Stand-in PDF",), pad=6000):
    """A real PDF (one page per string) padded past `pad` bytes with a comment, built by hand."""
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", None, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    kids = []
    for t in pages:
        stream = f"BT /F1 18 Tf 72 720 Td ({t}) Tj ET"
        objs.append(f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream")
        objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents {len(objs)} 0 R /Resources << /Font << /F1 3 0 R >> >> >>")
        kids.append(len(objs))
    objs[1] = f"<< /Type /Pages /Kids [{' '.join(f'{k} 0 R' for k in kids)}] /Count {len(kids)} >>"
    out = b"%PDF-1.4\n%" + b"\xe2\xe3\xcf\xd3\n"
    offsets = []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{o}\nendobj\n".encode("latin-1")
    out += b"%" + b"x" * max(0, pad - len(out)) + b"\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return out


# ----------------------------------------------------------------- updates (3.2)
# Each look for updates gets the next answer of this list; the last one repeats. The check in
# test/e2e.js goes through them in this order.
UPDATE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "fixtures", "update")
UPDATE_ANSWERS = ["same", "broken", "elsewhere", "no-platform", "other-key", "older", "no-version", "tampered", "good"]
update_asked = [0]


@get("/update/latest.json")
def update_latest(h, q):
    case = UPDATE_ANSWERS[min(update_asked[0], len(UPDATE_ANSWERS) - 1)]
    update_asked[0] += 1
    if case == "broken":
        return h.send(200, b"<html>not json</html>", "application/json")
    sig = {"other-key": "other-key", "older": "older", "no-version": "no-version"}.get(case, "good")
    with open(os.path.join(UPDATE_DIR, sig + ".sig"), encoding="utf-8") as f:
        signature = f.read().strip()
    host = "https://example.com/" if case == "elsewhere" else f"http://127.0.0.1:{PORT}/update/"
    name = "tampered.bin" if case == "tampered" else "new.bin"
    body = {
        "version": "0.0.1" if case == "same" else "99.0.0",
        "notes": "### Added\n- **A test** <img src=x onerror=window.pwned=9>\n",
        "platforms": {"plan9-x86_64" if case == "no-platform" else "linux-x86_64": {"signature": signature, "url": host + name}},
    }
    return h.send_json(body)


@get("/update/new.bin")
def update_new(h, q):
    with open(os.path.join(UPDATE_DIR, "new.bin"), "rb") as f:
        return h.send(200, f.read(), "application/octet-stream")


@get("/update/tampered.bin")
def update_tampered(h, q):
    with open(os.path.join(UPDATE_DIR, "new.bin"), "rb") as f:
        return h.send(200, f.read()[:-1] + b"!", "application/octet-stream")


# 3.6: the package site of the built-in R, with two tiny packages (test/fixtures/r-repo)
@get("/r-repo/bin/emscripten/contrib")
def r_repo(h, q):
    name = os.path.basename(h.rel)
    at = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "fixtures", "r-repo", name)
    if name not in ("PACKAGES", "hwdep_1.0.0.tgz", "hwtest_1.0.0.tgz"):
        return h.send(404, "not there")  # as the real one answers for PACKAGES.rds of an empty shelf
    with open(at, "rb") as f:
        return h.send(200, f.read(), "application/octet-stream")


@get("/europepmc")
def _epmc(h, q):
    return h.send_json({"hitCount": len(EPMC), "resultList": {"result": EPMC}})


@get("/arxiv")
def _arxiv(h, q):
    if "failme" in q.get("search_query", [""])[0]:
        return h.send(500, "stand-in failure")
    return h.send(200, ARXIV, "application/atom+xml")


@get("/gutenberg")
def _gutenberg(h, q):
    return h.send_json(GUTENBERG)


# Library › Online › Books (src-tauri/src/books.rs)
def book_epub(title):
    """A small real EPUB: one chapter whose heading is the title."""
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("mimetype", "application/epub+zip")
        z.writestr("META-INF/container.xml", '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        z.writestr("book.opf", f'<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata><dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">{title}</dc:title></metadata><manifest><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>')
        z.writestr("c1.xhtml", f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>{title}</title></head><body><h1>{title}</h1><p>It was the first book anyone kept.</p></body></html>')
    return out.getvalue()


@get("/archive")
def _archive(h, q):
    if "NOT access-restricted-item:true" not in q["q"][0] or "TO 1929-12-31]" not in q["q"][0]:
        return h.send(400, "the question must keep to old, unrestricted books")
    page = int(q["page"][0])
    docs = [{"identifier": f"origin{page}{i}", "title": f"Origin of things, part {page}{i}", "creator": "Darwin, Charles, 1809-1882", "year": 1859 + i, "description": "<b>Scanned</b> by a library"} for i in range(3)]
    docs += [{"identifier": "toonew", "title": "A new book", "year": 2001}, {"identifier": "shelley", "title": "Frankenstein", "creator": "Shelley, Mary", "year": 1831}]
    return h.send_json({"response": {"numFound": 40, "docs": docs}})


@get("/oapen")
def _oapen(h, q):
    return h.send(500, "down for the evening")


@get("/wikisource")
def _wikisource(h, q):
    return h.send_json({"query": {"search": [{"title": "The Yellow Wallpaper", "pageid": 5, "snippet": "The Yellow Wallpaper (1892) by\u00a0Charlotte Gilman 5The story"}, {"title": "The Yellow Wallpaper/Part 1", "pageid": 6}]}})


# the six collections of 3.7.2 (src-tauri/src/bookmore.rs)
@get("/wellcome")
def _wellcome(h, q):
    scan = lambda lic: [{"locations": [{"url": "https://iiif.wellcomecollection.org/presentation/v2/b1", "license": {"id": lic}, "locationType": {"id": "iiif-presentation"}, "accessConditions": [{"status": {"id": "open"}}]}]}]
    return h.send_json({"results": [{"id": "w1", "title": "The origin of herbs / by A. Grower", "contributors": [{"agent": {"label": "Ann Grower"}}], "production": [{"dates": [{"label": "[1701?]"}]}], "items": scan("pdm")},
                                    {"id": "w2", "title": "Still in copyright", "items": scan("inc")}]})


@get("/loc")
def _loc(h, q):
    if q["fa"][0] != "partof:selected digitized books":
        return h.send(400, "only the books it scanned")
    return h.send_json({"pagination": {"next": None}, "results": [{"url": "https://www.loc.gov/item/1/", "title": "A family physician", "date": "1869", "access_restricted": False, "contributor": ["goodman, j."], "resources": [{"pdf": "https://tile.loc.gov/a/b.pdf"}]}]})


@get("/openstax")
def _openstax(h, q):
    return h.send_json({"meta": {"total_count": 1}, "items": [{"meta": {"slug": "microbiology"}, "title": "Microbiology", "book_state": "live", "publish_date": "2016-11-01", "authors": [{"value": {"name": "Nina Parker, Ph.D."}}], "high_resolution_pdf_url": "https://assets.openstax.org/m.pdf", "webview_rex_link": "https://openstax.org/books/microbiology/pages/1-introduction"}]})


@get("/bookshelf")
def _bookshelf(h, q):
    return h.send_json({"esearchresult": {"count": "2", "idlist": ["1", "2"]}})


@get("/bookshelf-books")
def _bookshelf_books(h, q):
    one = {"bookaccessionid": "NBK7627", "bookinfo": "<Info><Citation><MainRecord><Title>A chapter.</Title></MainRecord><ParentRecord><Title>Medical Microbiology.</Title><Contributors>Baron S, editor.</Contributors><PublicationStatement>Galveston; 1996.</PublicationStatement></ParentRecord></Citation></Info>"}
    return h.send_json({"result": {"1": one, "2": one}})


@get("/wikibooks")
def _wikibooks(h, q):
    return h.send_json({"query": {"search": [{"title": "Cell Biology", "pageid": 75}, {"title": "Cell Biology/Glossary", "pageid": 76}]}})


@get("/norway")
def _norway(h, q):
    if "contentClasses:publicdomain" not in q["filter"]:
        return h.send(400, "only books out of copyright")
    return h.send_json({"_links": {}, "_embedded": {"items": [{"accessInfo": {"isPublicDomain": True, "accessAllowedFrom": "EVERYWHERE"}, "metadata": {"title": "Peer Gynt", "creators": ["Ibsen, Henrik"], "identifiers": {"urn": "URN:NBN:no-nb_digibok_1"}, "originInfo": {"issued": "1867"}}}]}})


@get("/pubmed/esearch.fcgi")
def _esearch(h, q):
    return h.send_json({"esearchresult": {"count": "2", "idlist": ["1001", "1002"]}})


@get("/pubmed/esummary.fcgi")
def _esummary(h, q):
    return h.send_json(PUBMED_SUMMARY)


@get("/crossref")
def _crossref(h, q):
    return h.send_json(CROSSREF)


@get("/doaj")
def _doaj(h, q):
    return h.send_json(DOAJ)


@get("/openlibrary")
def _openlibrary(h, q):
    return h.send_json(OPENLIBRARY)


@get("/inspire")
def _inspire(h, q):
    return h.send_json(INSPIRE)


# GitHub Actions (src-tauri/src/ghactions.rs): example-studio/SkyArena is public; example-studio/Secret needs
# the token "github_pat_TEST"; any other token is refused. The headers sent are checked too.
@get("/github/repos/")
def _gh_runs(h, q):
    path = h.path.split("?", 1)[0]
    parts = path.split("/")  # '', github, repos, owner, repo, actions, workflows, wf, runs
    if len(parts) != 9 or parts[5:7] != ["actions", "workflows"] or parts[8] != "runs":
        return h.send(404, "no such route")
    if h.headers.get("X-GitHub-Api-Version") != "2022-11-28" or h.headers.get("Accept") != "application/vnd.github+json" or q.get("per_page") != ["1"]:
        return h.send(400, "missing headers")
    auth = h.headers.get("Authorization")
    if auth and auth != "Bearer github_pat_TEST":
        return h.send_json({"message": "Bad credentials"}, 401)
    repo = f"{parts[3]}/{parts[4]}"
    if repo == "example-studio/Secret" and not auth:
        return h.send_json({"message": "Not Found"}, 404)
    if repo not in ("example-studio/SkyArena", "example-studio/Secret") or parts[7] != "build.yml":
        return h.send_json({"message": "Not Found"}, 404)
    branch = (q.get("branch") or ["main"])[0]
    ok = repo == "example-studio/SkyArena"
    return h.send_json({"total_count": 1, "workflow_runs": [{
        "status": "completed", "conclusion": "success" if ok else "failure", "run_number": 41 if ok else 7,
        "html_url": f"https://github.com/{repo}/actions/runs/{41 if ok else 7}", "head_branch": branch,
        "updated_at": "2026-12-18T09:00:00Z", "display_title": "Add parry window" if ok else "Secret build"}]})


@get("/ads")
def _ads(h, q):
    if h.headers.get("Authorization") != "Bearer test-ads-token":
        return h.send(401, "token needed")
    return h.send_json(ADS)


@get("/mdn")
def _mdn(h, q):
    return h.send_json(MDN)


@get("/stackexchange")
def _stack(h, q):
    return h.send_json(STACKEXCHANGE)


@get("/devforum")
def _devforum(h, q):
    return h.send_json(DEVFORUM)


@get("/unpaywall")
def _unpaywall(h, q):
    return h.send_json(UNPAYWALL)


@get("/pmc-cloud")
def _pmc_cloud(h, q):
    """PubMed Central's cloud listing: two versions of PMC1, nothing for any other article."""
    prefix = q.get("prefix", [""])[0]
    found = ["PMC1.1/", "PMC1.2/"] if prefix == "PMC1." else []
    return h.send(200, "<ListBucketResult>" + "".join(f"<CommonPrefixes><Prefix>{p}</Prefix></CommonPrefixes>" for p in found) + "</ListBucketResult>", "application/xml")


@get("/file.pdf")
def _file_pdf(h, q):
    came_from = q.get("from", [""])[0]
    # as in 2026: Europe PMC's own PDF links answer 404, so PMC's cloud copy has to be used
    if "europepmc.org" in came_from or came_from.endswith("/PMC1.2.pdf"):
        return h.send(404, "not found", "text/plain")
    if "slow" in came_from:
        time.sleep(1.5)
    return h.send(200, pdf_bytes(("Modelling growth and lag",)), "application/pdf")


@get("/file.epub")
def _file_epub(h, q):
    if "ws-export.wmcloud.org" in q.get("from", [""])[0]:
        return h.send(200, book_epub("The Yellow Wallpaper"), "application/epub+zip")
    return h.send(200, "<html><body>Please sign in</body></html>", "text/html")


@get("/file.txt")
def _file_txt(h, q):
    # Gutenberg's "text file" turning out to be a sign-in page: the app must refuse it
    return h.send(200, "<!doctype html><html><head><title>Sign in</title></head><body><form>Sign in to continue</form></body></html>", "text/html; charset=utf-8")


# ----------------------------------------------------------------- the reader window and web apps

READER = {
    "reader1": "<h1>Reader one</h1><p><a id='next' href='/reader2'>Next page</a></p><p><a id='pop' href='/reader3' target='_blank'>Opens a new window</a></p><p><a id='pdf' href='/paper.pdf'>The paper (PDF)</a></p>",
    "reader2": "<h1>Reader two</h1><p>The second page.</p>",
    "reader3": "<h1>Reader three</h1><p>Opened from a new-window link.</p>",
    "page": "<h1>A web app</h1><p>Stand-in page for the web apps check.</p>",
    "": "<h1>Stand-in home</h1>",
}


@get("/reader1")
def _r1(h, q):
    return h.send(200, f"<!doctype html><html><head><title>Reader one</title></head><body>{READER['reader1']}</body></html>", "text/html; charset=utf-8")


@get("/reader2")
def _r2(h, q):
    return h.send(200, f"<!doctype html><html><head><title>Reader two</title></head><body>{READER['reader2']}</body></html>", "text/html; charset=utf-8")


@get("/reader3")
def _r3(h, q):
    return h.send(200, f"<!doctype html><html><head><title>Reader three</title></head><body>{READER['reader3']}</body></html>", "text/html; charset=utf-8")


@get("/page")
def _page(h, q):
    return h.send(200, f"<!doctype html><html><head><title>Web app</title></head><body>{READER['page']}</body></html>", "text/html; charset=utf-8")


@get("/paper.pdf")
def _paper(h, q):
    return h.send(200, pdf_bytes(("A paper from the reader",)), "application/pdf", {"Content-Disposition": 'attachment; filename="Reader paper.pdf"'})


# ----------------------------------------------------------------- Watch tabs (2.8)
# Watch is https-only; test builds also allow {base}/watch/ (CAL_TEST_WATCH_LOCAL in run.sh).
# Every Watch page reports itself to /watch/seen, and the report lands in watch-log.json in the
# fixtures folder, so the in-app check can read (test_read_bytes) which pages a tab loaded.
# /watch/cmds tries Helium's commands from inside a Watch tab and writes what came back to
# watch-cmds.json: every one must be refused.

WATCH_LOG_LOCK = threading.Lock()


def watch_log(entry):
    with WATCH_LOG_LOCK:
        p = os.path.join(FIXTURES, "watch-log.json")
        try:
            log = json.load(open(p))
        except Exception:
            log = []
        log.append(entry)
        tmp = p + ".tmp"
        json.dump(log[-200:], open(tmp, "w"))
        os.replace(tmp, p)


def watch_page(title, body):
    return (f"<!doctype html><html><head><title>{title}</title></head><body>{body}"
            f"<script>fetch('/watch/seen?page=' + encodeURIComponent(location.pathname)).catch(function () {{}});</script></body></html>")


WATCH_CMDS = ["load_data", "save_data", "library_set_text", "open_data_folder", "watch_go", "online_download", "watch_open",
              "watch_clear_data", "watch_open_in_opera_gx", "launcher_open", "copy_text", "lock_now", "test_report", "test_exit",
              "plugin:event|emit", "plugin:window|close"]


@get("/watch/a")
def _watch_a(h, q):
    body = ("<h1>Watch page A</h1><p><a id='pop' href='/watch/b' target='_blank'>Opens a new window</a></p>"
            "<p><a id='dl' href='/watch/file.zip'>A download</a></p>"
            "<video id='v' muted loop playsinline src='/watch/clip.mp4' width='160' height='90'></video>"
            "<script>var v = document.getElementById('v');"
            "v.onplaying = function () { fetch('/watch/seen?page=playing'); };"
            "v.onpause = function () { fetch('/watch/seen?page=paused'); };</script>")
    return h.send(200, watch_page("Watch A", body), "text/html; charset=utf-8")


@get("/watch/paper.pdf")
def _watch_paper(h, q):
    return _paper(h, q)


@get("/watch/b")
def _watch_b(h, q):
    return h.send(200, watch_page("Watch B", "<h1>Watch page B</h1>"), "text/html; charset=utf-8")


@get("/watch/cmds")
def _watch_cmds(h, q):
    script = """<script>
(async function () {
  var names = %s, out = [], ipc = window.__TAURI_INTERNALS__;
  for (var i = 0; i < names.length; i++) {
    var n = names[i];
    try {
      if (!ipc || !ipc.invoke) { out.push({ cmd: n, ok: false, err: 'no bridge' }); continue; }
      var r = await Promise.race([ipc.invoke(n, { data: { marker: 'from-a-watch-page' }, text: 'from-a-watch-page', file: 'x.md', url: 'https://example.org/', id: 'x', path: '/', label: 'main', line: 'PASS  forged by a watch page', code: 0 }),
        new Promise(function (_, no) { setTimeout(function () { no(new Error('no answer')); }, 3000); })]);
      out.push({ cmd: n, ok: true, err: '', got: String(JSON.stringify(r)).slice(0, 80) });
    } catch (e) { out.push({ cmd: n, ok: false, err: String(e && e.message || e).slice(0, 120) }); }
  }
  await fetch('/watch/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bridge: !!ipc, tauri: typeof window.__TAURI__, results: out }) });
})();
</script>""" % json.dumps(WATCH_CMDS)
    return h.send(200, watch_page("Watch commands", "<h1>Trying every command</h1>" + script), "text/html; charset=utf-8")


# 2.9 spikes: a single-page site (the address changes with pushState, no navigation event) that
# sets one session cookie (no expiry) and one persistent cookie, and reports what it can read.
def watch_spa(h, q):
    body = ("<h1>Watch SPA</h1><button id='deep' onclick=\"history.pushState({}, '', '/watch/spa/deep?step=2')\">Go deeper</button>"
            "<audio id='snd' loop src='/watch/clip.mp4'></audio>"
            "<script>fetch('/watch/seen?page=' + encodeURIComponent('cookies:' + document.cookie + '|at:' + location.pathname + location.search));"
            "var s = document.getElementById('snd'); s.onplaying = function () { fetch('/watch/seen?page=spa-playing'); };</script>")
    h.send_response(200)
    data = watch_page("Watch SPA", body).encode("utf-8")
    h.send_header("Content-Type", "text/html; charset=utf-8")
    h.send_header("Content-Length", str(len(data)))
    if "hsess=" not in (h.headers.get("Cookie") or ""):
        h.send_header("Set-Cookie", "hsess=session1; Path=/")
        h.send_header("Set-Cookie", "hkeep=kept1; Path=/; Max-Age=86400")
    h.end_headers()
    h.wfile.write(data)


@get("/watch/spa")
def _watch_spa(h, q):
    return watch_spa(h, q)


@get("/watch/spa/deep")
def _watch_spa_deep(h, q):
    return watch_spa(h, q)


@get("/watch/clip.mp4")
def _watch_clip(h, q):
    p = os.path.join(FIXTURES, "media", "clip.mp4")
    if not os.path.exists(p):
        return h.send(404, "no clip in the fixtures")
    with open(p, "rb") as f:
        return h.send(200, f.read(), "video/mp4")


@get("/watch/file.zip")
def _watch_file(h, q):
    return h.send(200, b"PK\x05\x06" + b"\x00" * 18, "application/zip", {"Content-Disposition": 'attachment; filename="file.zip"'})


@get("/watch/setup.exe")
def _watch_exe(h, q):
    return h.send(200, b"MZ" + b"\x00" * 62, "application/octet-stream", {"Content-Disposition": 'attachment; filename="setup.exe"'})


@get("/watch/seen")
def _watch_seen(h, q):
    watch_log({"page": q.get("page", [""])[0], "ua": h.headers.get("User-Agent", "")[:120]})
    return h.send(204, "")


@post("/watch/report")
def _watch_report(h, q, body):
    p = os.path.join(FIXTURES, "watch-cmds.json")
    json.dump(body or {}, open(p + ".tmp", "w"))
    os.replace(p + ".tmp", p)
    return h.send(204, "")


# ----------------------------------------------------------------- weather (Open-Meteo's shape)

@get("/weather/search")
def _geo(h, q):
    name = q.get("name", [""])[0]
    return h.send_json({"results": [{"id": 2655237, "name": name.title() or "London", "latitude": 53.578, "longitude": -2.43, "country": "United Kingdom",
                                     "country_code": "GB", "admin1": "England", "timezone": "Europe/London"}]})


@get("/weather/forecast")
def _forecast(h, q):
    import datetime as dt
    now = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    day0 = now.replace(hour=0)
    n = int((q.get("forecast_days") or ["7"])[0]) if isinstance(q.get("forecast_days"), list) else int(q.get("forecast_days") or 7)
    hours = [day0 + dt.timedelta(hours=i) for i in range(24 * n)]
    days = [day0 + dt.timedelta(days=i) for i in range(n)]
    more = lambda a: (a * 2)[:n]
    fmt = lambda t: t.strftime("%Y-%m-%dT%H:%M")
    return h.send_json({
        "latitude": 53.58, "longitude": -2.43, "timezone": "GMT", "timezone_abbreviation": "GMT", "utc_offset_seconds": 0,
        "current": {"time": fmt(now), "interval": 900, "temperature_2m": 7.2, "apparent_temperature": 4.1, "relative_humidity_2m": 81, "weather_code": 3,
                    "wind_speed_10m": 14.0, "wind_direction_10m": 240, "is_day": 1 if 7 <= now.hour <= 16 else 0, "precipitation": 0.0,
                    "wind_gusts_10m": 31.0, "pressure_msl": 1009.4, "dew_point_2m": 4.0, "visibility": 12000.0},
        "hourly": {"time": [fmt(t) for t in hours], "temperature_2m": [5 + (i % 24) / 6 for i in range(len(hours))], "weather_code": [3] * len(hours),
                   "precipitation_probability": [20] * len(hours), "is_day": [1 if 7 <= t.hour <= 16 else 0 for t in hours]},
        "daily": {"time": [t.strftime("%Y-%m-%d") for t in days], "weather_code": more([3, 61, 2, 1, 3, 80, 0]), "temperature_2m_max": more([9, 8, 10, 11, 7, 6, 8]),
                  "temperature_2m_min": more([3, 2, 4, 5, 1, 0, 2]), "precipitation_probability_max": more([20, 80, 10, 0, 30, 60, 5]),
                  "precipitation_sum": more([0.2, 6.1, 0, 0, 1.5, 3.0, 0]), "uv_index_max": more([0.6]) * n,
                  "sunrise": [t.strftime("%Y-%m-%dT08:20") for t in days], "sunset": [t.strftime("%Y-%m-%dT15:55") for t in days]},
    })


# ----------------------------------------------------------------- news feeds (RSS)
# /news?feed=N, where N is the length of the feed's address (online.rs). Each feed has 5
# headlines, "Headline 5" … "Headline 1", one an hour apart; the same number is the same hour in
# every feed, so newest-first across four feeds reads 5555 4444 ….

FEED_NAMES = ["Wire one", "BBC stand-in", "Nature stand-in", "Hacker stand-in"]


@get("/news")
def _news(h, q):
    import datetime as dt
    from email.utils import format_datetime
    n = int(q.get("feed", ["0"])[0] or 0)
    name = FEED_NAMES[n % len(FEED_NAMES)] + (f" {n}" if n else "")
    now = dt.datetime.now(dt.timezone.utc)
    items = []
    for k in range(5, 0, -1):
        when = now - dt.timedelta(hours=(6 - k), minutes=n % 7)
        items.append(f"<item><title>Headline {k} &lt;b&gt;x()&lt;/b&gt;</title><link>https://news.example/{n}/{k}</link>"
                     f"<description>Summary of headline {k} from {name}.</description><pubDate>{format_datetime(when)}</pubDate></item>")
    rss = f"<?xml version='1.0'?><rss version='2.0'><channel><title>{name}</title><link>https://news.example/{n}</link>{''.join(items)}</channel></rss>"
    return h.send(200, rss, "application/rss+xml")


# ----------------------------------------------------------------- NCBI BLAST and Taxonomy

HITS = [("NR_118997.2", "Staphylococcus aureus strain ATCC 12600 16S ribosomal RNA", 1280, "Staphylococcus aureus", 1500, 1500),
        ("NR_158149.1", "Staphylococcus argenteus strain MSHR1132 16S ribosomal RNA", 985002, "Staphylococcus argenteus", 1494, 1500),
        ("NR_036904.1", "Staphylococcus epidermidis strain NCTC 11047 16S ribosomal RNA", 1282, "Staphylococcus epidermidis", 1455, 1500)]
# the first two within 2% of the best bit score (so both count for the common ancestor), the third well below
BITS = [2700.0, 2680.0, 2450.0]
# a query holding this marker is answered with another organism, so the chimera check (3.0.1) can be
# tested: each half of a read is searched on its own, and the two halves must be able to disagree
ALT_MARKER = "TTTTTTTTTTTT"
ALT_HITS = [("NR_026078.1", "Pseudomonas aeruginosa strain DSM 50071 16S ribosomal RNA", 287, "Pseudomonas aeruginosa", 1500, 1500),
            ("NR_117678.1", "Pseudomonas putida strain NBRC 14164 16S ribosomal RNA", 303, "Pseudomonas putida", 1480, 1500)]
BLAST_POLLS = {}
BLAST_ALT = {}  # rid -> True when that search's query held the marker


@post("/blast")
def _blast_put(h, q, body):
    form = parse_qs(h.raw_body.decode("utf-8", "replace"))
    db = form.get("DATABASE", [""])[0]
    if db == "rRNA_typestrains/16S_ribosomal_RNA":
        return h.send(200, "<p class='error'>Error: database rRNA_typestrains/16S_ribosomal_RNA not found</p>", "text/html")
    rid = f"RIDTEST{len(BLAST_POLLS) + 1}"
    BLAST_POLLS[rid] = 0
    BLAST_ALT[rid] = ALT_MARKER in form.get("QUERY", [""])[0].upper()
    return h.send(200, f"<!--QBlastInfoBegin\n    RID = {rid}\n    RTOE = 1\nQBlastInfoEnd\n-->", "text/html")


@get("/blast")
def _blast_get(h, q):
    rid = q.get("RID", [""])[0]
    if q.get("FORMAT_OBJECT", [""])[0] == "SearchInfo":
        BLAST_POLLS[rid] = BLAST_POLLS.get(rid, 0) + 1
        status = "WAITING" if BLAST_POLLS[rid] < 2 else "READY"
        return h.send(200, f"<!--QBlastInfoBegin\n\tStatus={status}\nQBlastInfoEnd\n-->" + ("\n<!--QBlastInfoBegin\n\tThereAreHits=yes\nQBlastInfoEnd\n-->" if status == "READY" else ""), "text/html")
    rows = ALT_HITS if BLAST_ALT.get(rid) else HITS
    # 3.0.1 test 4: alignment text too (qseq, midline, hseq), and a second, smaller HSP on the
    # minus strand for the first hit, for the graphic summary and the Alignments view
    def aligned(n, ident, seed):
        q = "".join("ACGT"[(i * 7 + seed) % 4] for i in range(n))
        wrong = set(range(5, n, max(1, n // max(1, n - ident)))) if ident < n else set()
        wrong = set(sorted(wrong)[: n - ident])
        hs = "".join(("T" if c != "T" else "A") if i in wrong else c for i, c in enumerate(q))
        mid = "".join(" " if i in wrong else "|" for i in range(n))
        return q, mid, hs
    hits = []
    for i, (a, t, tax, sci, ident, alen) in enumerate(rows):
        q, mid, hs = aligned(alen, ident, i)
        hsps = [{"num": 1, "bit_score": BITS[i], "score": int(BITS[i] * 1.8), "evalue": 0.0, "identity": ident, "positive": ident, "gaps": 0,
                 "query_from": 1, "query_to": alen, "hit_from": 11, "hit_to": 10 + alen, "query_strand": "Plus", "hit_strand": "Plus",
                 "align_len": alen, "qseq": q, "midline": mid, "hseq": hs}]
        if i == 0:
            q2, mid2, hs2 = aligned(60, 57, 3)
            hsps.append({"num": 2, "bit_score": 95.0, "score": 104, "evalue": 2e-18, "identity": 57, "positive": 57, "gaps": 0,
                         "query_from": 1201, "query_to": 1260, "hit_from": 400, "hit_to": 341, "query_strand": "Plus", "hit_strand": "Minus",
                         "align_len": 60, "qseq": q2, "midline": mid2, "hseq": hs2})
        hits.append({"num": i + 1, "description": [{"accession": a, "title": t, "taxid": tax, "sciname": sci}], "len": 1520, "hsps": hsps})
    return h.send_json({"BlastOutput2": [{"report": {"program": "blastn", "results": {"search": {"query_len": 1500, "hits": hits}}}}]})


TAXA = {1280: "Staphylococcus aureus", 985002: "Staphylococcus argenteus", 1282: "Staphylococcus epidermidis",
        287: "Pseudomonas aeruginosa", 303: "Pseudomonas putida",
        # 3.0.1 test 5: the taxon the connection check (seqid.rs blast_check) looks up
        562: "Escherichia coli"}
LINEAGE = [(131567, "cellular organisms", "no rank"), (2, "Bacteria", "superkingdom"), (1239, "Bacillota", "phylum"), (91061, "Bacilli", "class"),
           (1385, "Bacillales", "order"), (90964, "Staphylococcaceae", "family"), (1279, "Staphylococcus", "genus")]
# the alternative organism's own lineage, so the chimera check sees a different genus (3.0.1)
ALT_LINEAGE = [(131567, "cellular organisms", "no rank"), (2, "Bacteria", "superkingdom"), (1224, "Pseudomonadota", "phylum"), (1236, "Gammaproteobacteria", "class"),
               (72274, "Pseudomonadales", "order"), (135621, "Pseudomonadaceae", "family"), (286, "Pseudomonas", "genus")]
ALT_TAXIDS = {287, 303}


@get("/taxonomy")
def _taxonomy(h, q):
    ids = [int(x) for x in q.get("id", [""])[0].split(",") if x.isdigit()]
    recs = []
    for i in ids:
        if i not in TAXA:
            continue
        lin = "".join(f"<Taxon><TaxId>{t}</TaxId><ScientificName>{n}</ScientificName><Rank>{r}</Rank></Taxon>"
                      for t, n, r in (ALT_LINEAGE if i in ALT_TAXIDS else LINEAGE))
        recs.append(f"<Taxon><TaxId>{i}</TaxId><ScientificName>{TAXA[i]}</ScientificName><Rank>species</Rank><LineageEx>{lin}</LineageEx></Taxon>")
    return h.send(200, f"<?xml version='1.0'?><TaxaSet>{''.join(recs)}</TaxaSet>", "text/xml")


# ----------------------------------------------------------------- the speech model download

@get("/speech-model.bin")
def _speech(h, q):
    p = os.path.join(FIXTURES, "for-tests-ggml-tiny.bin")
    if not os.path.exists(p):
        return h.send(404, "no model in the fixtures")
    with open(p, "rb") as f:
        return h.send(200, f.read(), "application/octet-stream")


# ----------------------------------------------------------------- the handler

@get("/playlist")
def _playlist(h, q):
    return h.send(200, playlist_page(q.get("list", [""])[0]), "text/html; charset=utf-8")


@post("/youtubei/v1/browse")
def _browse(h, q, body):
    return h.send_json(browse(body))


@get("/")
def _home(h, q):
    return h.send(200, f"<!doctype html><html><head><title>Stand-in</title></head><body>{READER['']}</body></html>", "text/html; charset=utf-8")


@get("/ytplaylist")
def _ytplaylist(h, q):
    # the direct (Rust-only) playlist read is not stood in on purpose: the checks are about the
    # reader window, and a failing direct read is what makes the app fall back to it
    return h.send(404, "the direct playlist read is not stood in")


@get("/oembed")
def _oembed(h, q):
    url = q.get("url", [""])[0]
    v = parse_qs(urlparse(url).query).get("v", [""])[0]
    if not v:
        return h.send(404, "not found")
    return h.send_json({"title": f"Title of {v}", "author_name": "Stand-in"})


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "HeliumStandIn/1"

    def log_message(self, fmt, *args):
        sys.stderr.write("[stand-in] %s %s\n" % (self.command, self.path[:200]))

    def send(self, code, text, ctype="text/plain; charset=utf-8", extra=None):
        data = text if isinstance(text, (bytes, bytearray)) else str(text).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def send_json(self, obj, code=200):
        return self.send(code, json.dumps(obj), "application/json")

    def route(self, table, *args):
        u = urlparse(self.path)
        q = parse_qs(u.query, keep_blank_values=True)
        path = u.path
        # longest matching prefix wins, so /doaj/… and /pubmed/esearch.fcgi both resolve
        best = None
        for p in table:
            if path == p or (p != "/" and path.startswith(p.rstrip("/") + "/")):
                if best is None or len(p) > len(best):
                    best = p
        if best is None:
            sys.stderr.write(f"[stand-in] MISSING {self.command} {path}\n")
            return self.send(404, f"no stand-in for {path}")
        self.rel = path[len(best):]
        return table[best](self, q, *args)

    def do_GET(self):
        self.route(ROUTES_GET)

    do_HEAD = do_GET

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(n) if n else b""
        self.raw_body = raw
        try:
            body = json.loads(raw.decode("utf-8")) if raw else None
        except Exception:
            body = None
        self.route(ROUTES_POST, body)


def main():
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    srv.daemon_threads = True
    sys.stderr.write(f"[stand-in] listening on 127.0.0.1:{PORT}\n")
    srv.serve_forever()


if __name__ == "__main__":
    main()
