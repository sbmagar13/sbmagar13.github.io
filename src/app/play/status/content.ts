// Status: the bank of HTTP status codes and the everyday situations that
// produce them. Names follow RFC 9110 (and the RFC named in the line where
// a code lives elsewhere). Every line is one dry sentence, and accurate.

export interface Code {
  code: number;
  name: string;
  // One sentence about the code, read aloud after an answer and in the list.
  line: string;
}

export interface Situation {
  // A plain words situation; the player picks the code it ends in.
  prompt: string;
  code: number;
}

export const CODES: Code[] = [
  // 1xx
  {
    code: 100,
    name: 'Continue',
    line: 'The server has seen your headers and is willing to see the body too, so go on and send it.',
  },
  {
    code: 101,
    name: 'Switching Protocols',
    line: 'The server agreed to change protocols, which is how a plain request turns into a WebSocket.',
  },
  {
    code: 103,
    name: 'Early Hints',
    line: 'A heads up before the real response, from RFC 8297: start fetching these stylesheets while the server finishes thinking.',
  },
  // 2xx
  {
    code: 200,
    name: 'OK',
    line: 'It worked, or at least the server says so, which is not always the same thing.',
  },
  {
    code: 201,
    name: 'Created',
    line: 'Something new exists now, and the Location header tells you where it lives.',
  },
  {
    code: 202,
    name: 'Accepted',
    line: 'The server took your request and will get to it later, which is a promise and not a result.',
  },
  {
    code: 203,
    name: 'Non-Authoritative Information',
    line: 'It worked, but a proxy on the way changed the response, so this is not quite what the origin server sent.',
  },
  {
    code: 204,
    name: 'No Content',
    line: 'Done, nothing to show you, and the page you are on stays exactly where it is.',
  },
  {
    code: 205,
    name: 'Reset Content',
    line: 'Done, and the server would like the form you just sent cleared, ready for the next entry.',
  },
  {
    code: 206,
    name: 'Partial Content',
    line: 'Here is the slice of the file you asked for, which is how video seeks and paused downloads work.',
  },
  // 3xx
  {
    code: 300,
    name: 'Multiple Choices',
    line: 'There is more than one version of this, and the server lists them so you can pick, which almost nobody does in practice.',
  },
  {
    code: 301,
    name: 'Moved Permanently',
    line: 'Update your bookmarks, and your links, and that one script nobody owns.',
  },
  {
    code: 302,
    name: 'Found',
    line: 'It is over there for now, so keep using this address and ask again next time.',
  },
  {
    code: 303,
    name: 'See Other',
    line: 'Your request was handled, now GET this other address for the result, which is how a form submit survives a refresh.',
  },
  {
    code: 304,
    name: 'Not Modified',
    line: 'Nothing has changed since you last asked, so use the copy you already have.',
  },
  {
    code: 307,
    name: 'Temporary Redirect',
    line: 'Go there for now and keep the same method and body, unlike the old 302 habit of turning a POST into a GET.',
  },
  {
    code: 308,
    name: 'Permanent Redirect',
    line: 'Like 301, but the method and body must survive the trip, so a POST stays a POST.',
  },
  // 4xx
  {
    code: 400,
    name: 'Bad Request',
    line: 'The server could not make sense of what you sent, and it is not going to guess.',
  },
  {
    code: 401,
    name: 'Unauthorized',
    line: 'You have not proven who you are yet, which is what it means despite the name.',
  },
  {
    code: 402,
    name: 'Payment Required',
    line: 'Reserved for future use since 1997, and the future keeps not arriving.',
  },
  {
    code: 403,
    name: 'Forbidden',
    line: 'The server knows exactly who you are, and the answer is still no.',
  },
  {
    code: 404,
    name: 'Not Found',
    line: 'There is nothing at this address, or the server would rather not say that there is.',
  },
  {
    code: 405,
    name: 'Method Not Allowed',
    line: 'The address is fine, but you cannot do that to it, and the Allow header lists what you can.',
  },
  {
    code: 406,
    name: 'Not Acceptable',
    line: 'The server has the resource, just not in any format your Accept header is willing to take.',
  },
  {
    code: 407,
    name: 'Proxy Authentication Required',
    line: 'Like 401, except it is the proxy in between that wants your credentials, and Proxy-Authenticate says how.',
  },
  {
    code: 408,
    name: 'Request Timeout',
    line: 'The server got bored waiting for the rest of your request and closed the connection.',
  },
  {
    code: 409,
    name: 'Conflict',
    line: 'What you asked for clashes with the current state of things, often because someone else got there first.',
  },
  {
    code: 410,
    name: 'Gone',
    line: 'It used to be here, it is not coming back, and unlike a 404 the server is saying so on purpose.',
  },
  {
    code: 411,
    name: 'Length Required',
    line: 'The server wants a Content-Length header before it will read a body of unknown size.',
  },
  {
    code: 412,
    name: 'Precondition Failed',
    line: 'You said only do this if nothing has changed, with If-Match or a similar header, and something had.',
  },
  {
    code: 413,
    name: 'Content Too Large',
    line: 'The body you sent is bigger than the server is willing to hold, so the upload stops here.',
  },
  {
    code: 414,
    name: 'URI Too Long',
    line: 'The address itself was too long for the server, which usually means somebody put a whole document in a query string.',
  },
  {
    code: 415,
    name: 'Unsupported Media Type',
    line: 'The server does not read that format, so the Content-Type you sent is the problem, not the content.',
  },
  {
    code: 416,
    name: 'Range Not Satisfiable',
    line: 'You asked for bytes the file does not have, and the Content-Range header tells you how big it really is.',
  },
  {
    code: 417,
    name: 'Expectation Failed',
    line: 'Your Expect header asked for something the server, or a proxy in front of it, cannot meet, and 100-continue is the only thing anyone asks for.',
  },
  {
    code: 418,
    name: 'I’m a teapot',
    line: 'From RFC 2324, an April Fools joke from 1998, and the one status code everyone can name.',
  },
  {
    code: 421,
    name: 'Misdirected Request',
    line: 'The request reached a server that does not answer for that host, which happens when one connection is shared between several domains.',
  },
  {
    code: 422,
    name: 'Unprocessable Content',
    line: 'The request was well formed and the server understood it, but the contents made no sense, like a birthday in month 14.',
  },
  {
    code: 423,
    name: 'Locked',
    line: 'Someone holds a lock on this and it is not you, a WebDAV code (RFC 4918) you meet when a shared document is checked out.',
  },
  {
    code: 424,
    name: 'Failed Dependency',
    line: 'This action depended on another one that failed, so it was not done either, a WebDAV code (RFC 4918) for requests that travel in groups.',
  },
  {
    code: 425,
    name: 'Too Early',
    line: 'The server will not act on a request that arrived in TLS early data, in case it is a replay (RFC 8470).',
  },
  {
    code: 426,
    name: 'Upgrade Required',
    line: 'The server refuses to talk on this protocol and names the one it wants in the Upgrade header.',
  },
  {
    code: 428,
    name: 'Precondition Required',
    line: 'The server wants an If-Match or similar header first, so two writers cannot silently overwrite each other.',
  },
  {
    code: 429,
    name: 'Too Many Requests',
    line: 'You have been asking too fast, and the Retry-After header says how long to sit quietly.',
  },
  {
    code: 431,
    name: 'Request Header Fields Too Large',
    line: 'Your headers are too big, usually a cookie that has been growing quietly for years.',
  },
  {
    code: 451,
    name: 'Unavailable For Legal Reasons',
    line: 'Blocked by a legal demand, with a number borrowed from the novel Fahrenheit 451 (RFC 7725).',
  },
  // 5xx
  {
    code: 500,
    name: 'Internal Server Error',
    line: 'Something broke on the server and the details are in a log that someone will read eventually.',
  },
  {
    code: 501,
    name: 'Not Implemented',
    line: 'The server does not know how to do that method at all, for any resource.',
  },
  {
    code: 502,
    name: 'Bad Gateway',
    line: 'A proxy in the middle asked the server behind it and got garbage, or nothing, back.',
  },
  {
    code: 503,
    name: 'Service Unavailable',
    line: 'The server is up but cannot take this right now, which is what overload and maintenance both look like.',
  },
  {
    code: 504,
    name: 'Gateway Timeout',
    line: 'A proxy in the middle waited for the server behind it, and the server never answered.',
  },
  {
    code: 505,
    name: 'HTTP Version Not Supported',
    line: 'The server does not speak the HTTP version you used, which is rare and a little impressive.',
  },
  {
    code: 506,
    name: 'Variant Also Negotiates',
    line: 'The server’s content negotiation picked a variant that is itself set up to negotiate, a configuration loop from RFC 2295.',
  },
  {
    code: 507,
    name: 'Insufficient Storage',
    line: 'The server ran out of room to store what you sent, a WebDAV code (RFC 4918) that still turns up in the wild.',
  },
  {
    code: 508,
    name: 'Loop Detected',
    line: 'The server found itself going round in circles while handling the request, and gave up (RFC 5842).',
  },
  {
    code: 510,
    name: 'Not Extended',
    line: 'The request needs an HTTP extension the server does not have, from RFC 2774, an experiment that was later marked historic.',
  },
  {
    code: 511,
    name: 'Network Authentication Required',
    line: 'You need to log in to the network first, which is the captive portal at every hotel and airport (RFC 6585).',
  },
];

export const SITUATIONS: Situation[] = [
  // 1xx
  { prompt: 'You sent the headers of a big upload, asked whether to bother with the body, and the server said go ahead.', code: 100 },
  { prompt: 'A chat app asks the server to turn this plain request into a WebSocket connection.', code: 101 },
  { prompt: 'Before the page is ready, the server tells the browser to start fetching the stylesheet now.', code: 103 },
  // 2xx
  { prompt: 'The page loaded, everything is fine, nothing to report.', code: 200 },
  { prompt: 'Your health check endpoint answers and all is well.', code: 200 },
  { prompt: 'You posted a form to open a new account, and the account now exists.', code: 201 },
  { prompt: 'You asked for a report that takes an hour to build; the server took the job and will email you.', code: 202 },
  { prompt: 'A proxy on the way rewrote the page before it reached you, and the response says so rather than passing it off as the original.', code: 203 },
  { prompt: 'You clicked delete, it worked, and there was nothing left to show you.', code: 204 },
  { prompt: 'You saved a draft, the server stored it, and sent nothing back to display.', code: 204 },
  { prompt: 'You keyed one row into a stock take form, the server took it, and asks for the fields to be cleared for the next row.', code: 205 },
  { prompt: 'You scanned a barcode into a form, it went in, and the server wants the field blank again for the next scan.', code: 205 },
  { prompt: 'You dragged the video scrubber to the middle and the player asked for just that part of the file.', code: 206 },
  // 3xx
  { prompt: 'One address, the same document in three languages, and the server lists them and leaves the choice to you.', code: 300 },
  { prompt: 'You asked for a page that moved for good and will not be coming back to this address.', code: 301 },
  { prompt: 'You followed a link from an old blog post and landed on the site’s new domain instead, for good.', code: 301 },
  { prompt: 'You open a bookmarked page while logged out, the site sends you to the login page for now, and the bookmark stays as it was.', code: 302 },
  { prompt: 'Your order form posted fine, and the server sends you to GET the confirmation page so a refresh cannot order twice.', code: 303 },
  { prompt: 'Your browser asked whether the logo had changed since yesterday, and it had not.', code: 304 },
  { prompt: 'The CDN has a cached copy, you asked whether it changed, and it told you to keep yours.', code: 304 },
  { prompt: 'The server wants your PUT resent to a different address for now, same method, same body.', code: 307 },
  { prompt: 'The API moved to a new domain for good and insists your POST stays a POST on the way there.', code: 308 },
  // 4xx
  { prompt: 'Your JSON was missing a closing brace and the server could not parse it.', code: 400 },
  { prompt: 'You tried to open a staff only page without logging in first.', code: 401 },
  { prompt: 'Your password manager filled in the wrong site and the API said prove who you are first.', code: 401 },
  { prompt: 'A code reserved since 1997 for the day the web would have payments built in.', code: 402 },
  { prompt: 'You are logged in, and the page is still not for you.', code: 403 },
  { prompt: 'You typed the address of a page that does not exist, and the server says so.', code: 404 },
  { prompt: 'A page that was there last week, and now nothing is at the address.', code: 404 },
  { prompt: 'You sent a DELETE to an address that only ever accepts GET.', code: 405 },
  { prompt: 'You asked for the data as XML, and the server only has it in JSON.', code: 406 },
  { prompt: 'The office proxy will not forward your request until you log in to the proxy itself, separate from any site.', code: 407 },
  { prompt: 'Your browser is set to go through a proxy, and the proxy wants its own username and password before it forwards anything.', code: 407 },
  { prompt: 'The server waited for the rest of your request, your connection stalled, and it hung up.', code: 408 },
  { prompt: 'You and a colleague edited the same wiki page at once, and your save landed second.', code: 409 },
  { prompt: 'A product page for something discontinued, and the shop wants you to know it is gone for good.', code: 410 },
  { prompt: 'You started an upload without saying how long it would be, and the server wants to know first.', code: 411 },
  { prompt: 'You sent your edit with an If-Match header, and the ETag no longer matched because someone saved first.', code: 412 },
  { prompt: 'You sent a PUT with If-None-Match: * to create a file only if it did not exist, and it existed.', code: 412 },
  { prompt: 'You tried to upload a 4 GB video to a form that allows 10 MB.', code: 413 },
  { prompt: 'You put an entire novel in the query string and the server refused the address.', code: 414 },
  { prompt: 'You uploaded a .exe where the API wanted JSON.', code: 415 },
  { prompt: 'You asked for bytes 5000 to 6000 of a file that is 3000 bytes long.', code: 416 },
  { prompt: 'You sent Expect: 100-continue before a big upload, and the server, or a proxy in front of it, will not play along.', code: 417 },
  { prompt: 'You asked a teapot, over HTTP, to brew you a coffee.', code: 418 },
  { prompt: 'Your browser reused one HTTPS connection for two sites on the same certificate, and the server says it does not answer for the second one.', code: 421 },
  { prompt: 'Your JSON was perfectly valid, but the end date was before the start date.', code: 422 },
  { prompt: 'You tried to save a shared document that a colleague has checked out, and the lock is theirs.', code: 423 },
  { prompt: 'The file you want to overwrite on the team drive is locked by someone else’s editor, and the server will not let you in.', code: 423 },
  { prompt: 'Several property changes went in together over WebDAV, one failed, and the rest were refused because they depended on it.', code: 424 },
  { prompt: 'Your request arrived in TLS early data, and the server will not act on it in case it is a replay.', code: 425 },
  { prompt: 'The server will only talk over a newer protocol and tells you which one to switch to.', code: 426 },
  { prompt: 'The API wants an If-Match header on every update, so nobody overwrites anybody.', code: 428 },
  { prompt: 'You hit refresh twenty times in a row and the site asked you to slow down.', code: 429 },
  { prompt: 'A bot hammered the login form and the server started refusing after the hundredth try in a minute.', code: 429 },
  { prompt: 'Your cookies have grown so big the server refuses to read your headers at all.', code: 431 },
  { prompt: 'A court order means the article cannot be shown in your country.', code: 451 },
  // 5xx
  { prompt: 'Something blew up on the server and the error page says nothing useful.', code: 500 },
  { prompt: 'A deploy went wrong and every page shows a blank error with no explanation.', code: 500 },
  { prompt: 'You used a method the server has never heard of.', code: 501 },
  { prompt: 'The load balancer asked the app behind it and got back something that was not HTTP.', code: 502 },
  { prompt: 'A proxy got a reply from upstream that it could not understand.', code: 502 },
  { prompt: 'The site is down for maintenance and promises to be back soon.', code: 503 },
  { prompt: 'Black Friday, the shop cannot keep up, and it asks you to try again shortly.', code: 503 },
  { prompt: 'The load balancer waited for the app behind it and gave up waiting.', code: 504 },
  { prompt: 'The payment gateway behind the site took so long that the front door gave up.', code: 504 },
  { prompt: 'You sent a request claiming HTTP/7.2, and the server does not speak that.', code: 505 },
  { prompt: 'The server’s content negotiation points at a variant that is itself set up to negotiate, and the server notices the loop.', code: 506 },
  { prompt: 'The server ran out of disk while storing your upload.', code: 507 },
  { prompt: 'A WebDAV request kept pointing back at itself until the server noticed.', code: 508 },
  { prompt: 'Your request insists on an HTTP extension the server has never heard of, so it refuses to go further.', code: 510 },
  { prompt: 'You joined the hotel wifi and every page you open turns into a login screen.', code: 511 },
];
