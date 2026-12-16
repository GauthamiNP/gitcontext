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
| 36 | How does requests guess the filename of a file object being uploaded? | src/requests/utils.py | guess_filename | own |
| 37 | How is the size of a request body measured for files, strings and streams? | src/requests/utils.py | super_len | own |
| 38 | How are percent-escape sequences in a URL un-escaped and re-quoted? | src/requests/utils.py | requote_uri; unquote_unreserved | own |
| 39 | How is the encoding found from the Content-Type header? | src/requests/utils.py | get_encoding_from_headers; _parse_content_type_header | own |
| 40 | How does requests detect whether a JSON body is UTF-8, UTF-16 or UTF-32? | src/requests/utils.py | guess_json_utf | own |
| 41 | How are username and password extracted from a URL like http://user:pass@host? | src/requests/utils.py | get_auth_from_url | own |
| 42 | How is a scheme added to a URL that doesn't have one? | src/requests/utils.py | prepend_scheme_if_needed | own |
| 43 | How is the fragment and auth part stripped from a URL? | src/requests/utils.py | urldefragauth | own |
| 44 | How does requests temporarily set an environment variable? | src/requests/utils.py | set_environ | own |
| 45 | How is a CIDR mask like /24 converted to dotted netmask form? | src/requests/utils.py | dotted_netmask | own |
| 46 | How are files inside zip archives (like a bundled CA cert) handled? | src/requests/utils.py | extract_zipped_paths | own |
| 47 | How is a list header like "token, token2" parsed per RFC 2068? | src/requests/utils.py | parse_list_header | own |
| 48 | How is a dict header like 'foo="bar", baz=1' parsed? | src/requests/utils.py | parse_dict_header | own |
| 49 | How does a streaming response get decoded to text chunk by chunk? | src/requests/utils.py | stream_decode_response_unicode | own |
| 50 | How does the proxy selection pick the most specific proxy key for a URL? | src/requests/utils.py | select_proxy | own |
| 51 | How does Response.iter_lines split a stream into lines? | src/requests/models.py | Response.iter_lines | own |
| 52 | What does Response.ok return? | src/requests/models.py | Response.ok; Response.__bool__ | own |
| 53 | How do you tell whether a response is a permanent redirect (301/308)? | src/requests/models.py | Response.is_permanent_redirect | own |
| 54 | How does Response.content read the whole body and what error if it was already consumed? | src/requests/models.py | Response.content | own |
| 55 | How are query parameters encoded into the URL? | src/requests/models.py | RequestEncodingMixin._encode_params; PreparedRequest.prepare_url | own |
| 56 | How is the request body prepared for json=, data= and files=? | src/requests/models.py | PreparedRequest.prepare_body | own |
| 57 | How is the HTTP method normalized when preparing a request? | src/requests/models.py | PreparedRequest.prepare_method | own |
| 58 | How does prepare_cookies generate the Cookie header? | src/requests/models.py | PreparedRequest.prepare_cookies; get_cookie_header | own |
| 59 | How is a hook registered on a Request object? | src/requests/models.py | RequestHooksMixin.register_hook | own |
| 60 | How is the path and query of a URL built for the request line? | src/requests/models.py | RequestEncodingMixin.path_url | own |
| 61 | How is a response closed and its connection released back to the pool? | src/requests/models.py | Response.close | own |
| 62 | How can a PreparedRequest be copied? | src/requests/models.py | PreparedRequest.copy | own |
| 63 | What does the top-level requests.get() function do? | src/requests/api.py | get; request | own |
| 64 | How does requests.request() make sure sockets are closed after a one-off call? | src/requests/api.py | request | own |
| 65 | How does a Session send a PreparedRequest, apply hooks and handle redirects? | src/requests/sessions.py | Session.send | own |
| 66 | How do you register a custom transport adapter for a URL prefix? | src/requests/sessions.py | Session.mount | own |
| 67 | How are request hooks and session hooks merged? | src/requests/sessions.py | merge_hooks | own |
| 68 | What does a Session set up in its constructor (headers, auth, proxies, adapters)? | src/requests/sessions.py | Session.__init__ | own |
| 69 | How does a Session build a PreparedRequest with its cookies and auth? | src/requests/sessions.py | Session.prepare_request | own |
| 70 | How do sessions close all adapters? | src/requests/sessions.py | Session.close | own |
| 71 | How are proxies re-evaluated when following a redirect? | src/requests/sessions.py | SessionRedirectMixin.rebuild_proxies | own |
| 72 | How is the Location header turned into the next redirect URL? | src/requests/sessions.py | SessionRedirectMixin.get_redirect_target | own |
| 73 | How do you remove a cookie by name from a jar? | src/requests/cookies.py | remove_cookie_by_name; RequestsCookieJar.__delitem__ | own |
| 74 | How are two cookie jars merged? | src/requests/cookies.py | merge_cookies | own |
| 75 | How is a Morsel from http.cookies converted to a Cookie? | src/requests/cookies.py | morsel_to_cookie | own |
| 76 | How do you create a cookie with default domain and path values? | src/requests/cookies.py | create_cookie | own |
| 77 | Why does requests wrap the request in a MockRequest for cookielib? | src/requests/cookies.py | MockRequest | own |
| 78 | How does RequestsCookieJar.get_dict filter by domain and path? | src/requests/cookies.py | RequestsCookieJar.get_dict | own |
| 79 | What information does `python -m requests.help` print for bug reports? | src/requests/help.py | info; main | own |
| 80 | How do you look up an HTTP status code by name like codes.not_found? | src/requests/structures.py | LookupDict; LookupDict.__getattr__ | own |
| 81 | How does the connection pool key include TLS settings like cert and verify? | src/requests/adapters.py | HTTPAdapter.build_connection_pool_key_attributes; HTTPAdapter.get_connection_with_tls_context | own |
| 82 | Which URL is sent to the proxy: full URL or just the path? | src/requests/adapters.py | HTTPAdapter.request_url | own |
| 83 | How does HTTPAdapter configure max_retries? | src/requests/adapters.py | HTTPAdapter.__init__ | own |
| 84 | What is the base class for all transport adapters? | src/requests/adapters.py | BaseAdapter | own |
| 85 | ReadTimeout vs ConnectTimeout: what's the difference? | src/requests/exceptions.py | ReadTimeout; ConnectTimeout; Timeout | own |
| 86 | Which exception is raised for a URL without http:// or https://? | src/requests/exceptions.py | MissingSchema | own |
| 87 | What error is raised when a chunked response sends an invalid chunk? | src/requests/exceptions.py | ChunkedEncodingError | own |
| 88 | What is the base exception class for all requests errors? | src/requests/exceptions.py | RequestException | own |
| 89 | What happens if a body stream can't be rewound for a redirect? | src/requests/utils.py | rewind_body; UnrewindableBodyError | own |
| 90 | How does HTTPProxyAuth set the Proxy-Authorization header? | src/requests/auth.py | HTTPProxyAuth.__call__; HTTPProxyAuth | own |
