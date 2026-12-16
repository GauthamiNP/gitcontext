# Eval questions (gold set)

Add a question whenever you notice one while reading the code. Record the
file + symbol that actually answers it; this becomes the Recall@K ground truth.
Several acceptable symbols can be listed in the symbol cell, separated by `;`.

Mix of styles on purpose: most are natural-language ("how/where does X
happen"), some use exact identifiers or error text (where BM25 should win).
Target: 75-100 questions. Mine more from closed issues and PR titles.

| # | Question | Answer file | Answer symbol | Source (PR/issue/own) |
|---|----------|-------------|---------------|-----------------------|
| 1 | Where are HTTP redirects followed? | src/requests/sessions.py | SessionRedirectMixin.resolve_redirects | own |
| 2 | How is the Authorization header removed on cross-host redirects? | src/requests/sessions.py | SessionRedirectMixin.rebuild_auth; SessionRedirectMixin.should_strip_auth | own |
| 3 | Where does requests decide which proxy to use? | src/requests/utils.py | select_proxy; resolve_proxies; get_environ_proxies | own |
| 4 | Why does a POST become a GET after a 302 or 303 redirect? | src/requests/sessions.py | SessionRedirectMixin.rebuild_method | own |
| 5 | Which exception is raised when there are more than 30 redirects? | src/requests/exceptions.py | TooManyRedirects | own |
| 6 | How does requests check the no_proxy environment variable? | src/requests/utils.py | should_bypass_proxies | own |
| 7 | How are credentials read from the user's .netrc file? | src/requests/utils.py | get_netrc_auth | own |
| 8 | How is the Content-Length header calculated for a request body? | src/requests/models.py | PreparedRequest.prepare_content_length; super_len | own |
| 9 | How is a multipart/form-data body built for file uploads? | src/requests/models.py | RequestEncodingMixin._encode_files | own |
| 10 | What does raise_for_status do for 4xx and 5xx responses? | src/requests/models.py | Response.raise_for_status | own |
| 11 | How does streaming download iterate over response chunks? | src/requests/models.py | Response.iter_content | own |
| 12 | How is the response text encoding guessed when the server doesn't send one? | src/requests/models.py | Response.apparent_encoding; Response.text | own |
| 13 | How does digest authentication compute the Authorization header? | src/requests/auth.py | HTTPDigestAuth.build_digest_header | own |
| 14 | What happens when the server answers 401 to a digest auth request? | src/requests/auth.py | HTTPDigestAuth.handle_401 | own |
| 15 | How is a Basic auth header string encoded? | src/requests/auth.py | _basic_auth_str | own |
| 16 | Where is the urllib3 connection pool created? | src/requests/adapters.py | HTTPAdapter.init_poolmanager | own |
| 17 | How are TLS certificates verified and where does the CA bundle come from? | src/requests/adapters.py | HTTPAdapter.cert_verify | own |
| 18 | How does the adapter convert a urllib3 response into a requests Response? | src/requests/adapters.py | HTTPAdapter.build_response | own |
| 19 | Where are urllib3 exceptions translated into requests exceptions like ConnectTimeout? | src/requests/adapters.py | HTTPAdapter.send | own |
| 20 | How does a Session pick which transport adapter to use for a URL? | src/requests/sessions.py | Session.get_adapter | own |
| 21 | How are session-level settings merged with per-request settings? | src/requests/sessions.py | merge_setting; Session.merge_environment_settings | own |
| 22 | What does Session.request do end to end? | src/requests/sessions.py | Session.request | own |
| 23 | How are cookies from a response saved into the cookie jar? | src/requests/cookies.py | extract_cookies_to_jar | own |
| 24 | How do you build a cookie jar from a plain dict? | src/requests/cookies.py | cookiejar_from_dict | own |
| 25 | Why does getting a cookie by name raise CookieConflictError? | src/requests/cookies.py | RequestsCookieJar._find_no_duplicates; CookieConflictError | own |
| 26 | Where are header names treated case-insensitively? | src/requests/structures.py | CaseInsensitiveDict | own |
| 27 | How are response hooks dispatched? | src/requests/hooks.py | dispatch_hook | own |
| 28 | How is the URL validated and IDNA-encoded before sending? | src/requests/models.py | PreparedRequest.prepare_url; PreparedRequest._get_idna_encoded_host | own |
| 29 | What is the default User-Agent header? | src/requests/utils.py | default_user_agent; default_headers | own |
| 30 | How does requests rewind a file body before re-sending it on redirect? | src/requests/utils.py | rewind_body | own |
| 31 | Where are header values checked for leading whitespace or newlines? | src/requests/utils.py | check_header_validity; _validate_header_part | own |
| 32 | How is the Link header parsed into a dict? | src/requests/models.py | Response.links; parse_header_links | own |
| 33 | InvalidJSONError JSONDecodeError when calling .json() | src/requests/models.py | Response.json | own |
| 34 | How are proxy credentials added as Proxy-Authorization headers? | src/requests/adapters.py | HTTPAdapter.proxy_headers | own |
| 35 | How does requests check that an IP address is inside a CIDR range? | src/requests/utils.py | address_in_network | own |
