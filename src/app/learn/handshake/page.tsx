import Link from '@/components/Site/Link';
import LearnPage, { learnMetadata } from '@/components/Learn/LearnPage';
import { SectionTitle } from '@/components/Site/Page';
import shared from '@/components/Learn/learn.module.css';
import Explainer from './Explainer';
import { DEFAULT_RTT, PROTOCOLS, firstByteMs, fmtMs, rttWord } from './content';

export const metadata = learnMetadata('handshake');

// The numbers in the prose come from content.ts at the default round trip,
// so the text cannot drift from the drawing.
export default function Page() {
  const tls13 = fmtMs(firstByteMs('h2-tls13', DEFAULT_RTT));
  const tls12 = fmtMs(firstByteMs('h1-tls12', DEFAULT_RTT));
  const quic0 = fmtMs(firstByteMs('h3-0rtt', DEFAULT_RTT));
  return (
    <LearnPage
      slug="handshake"
      intro={
        <>
          Pick a protocol, set the round trip or let the page measure yours, and read the moment each message lands.
          Until your own round trip has been measured, the drawing uses 40 ms.
        </>
      }
    >
      <Explainer />

      <SectionTitle id="tax">The latency tax</SectionTitle>
      <div className={shared.prose}>
        <p>
          Nothing in the response can exist before the handshake is done. Until the request arrives the server has not
          seen a byte of it: it does not know which page you want, it cannot start the query or open the file. However
          fast it is, it starts work only after two or three round trips that carry no content at all, and the first
          byte of its answer needs one more to come back. At {fmtMs(DEFAULT_RTT)} a round trip, HTTP/2 over TLS 1.3 puts
          that first byte {tls13} out before the server has done a microsecond of work; TLS 1.2 puts it at {tls12}. From
          the far end of an ocean a server that answers in 5 ms and one that answers in 50 look nearly the same, and the
          same is true the other way: a slow server next door hides behind a short wire. This is why time to first byte
          on a cold connection is mostly geography, and why the{' '}
          <Link href="/play/ping">Ping game</Link> counts it as three round trips.
        </p>
      </div>

      <SectionTitle id="warm">What keeps a connection warm</SectionTitle>
      <div className={shared.prose}>
        <p>
          Everything that avoids the tax amounts to not shaking hands again. HTTP/1.1 keeps the connection open after a
          response so the next request can reuse it. HTTP/2 puts every request to a host on one connection, as
          interleaved streams, so there is one handshake per host instead of one per file, and it may reuse that
          connection for any other hostname the same certificate covers and the same address serves, which is called
          connection coalescing. TLS 1.3 resumption lets a returning client skip the certificate and, with 0-RTT, the
          round trip. An Alt-Svc header on an HTTP/2 response tells the browser the site also speaks HTTP/3, so the next
          visit can take the QUIC path. And a <code>rel=&quot;preconnect&quot;</code> hint in the HTML has the browser
          open a connection to a host it will need, lookup and handshakes included, while it is still parsing, so the
          tax is paid in the background instead of in front of a request. TCP Fast Open went at the problem from
          below, letting a returning client put data in the SYN itself, but it needs both ends and every middlebox on
          the path to cooperate, and in practice it is rarely on; QUIC gets the same saving by not being TCP.
        </p>
      </div>

      <SectionTitle id="operator">What to do about it</SectionTitle>
      <div className={shared.prose}>
        <p>
          Terminate TLS as close to users as you can: a CDN edge or a regional load balancer turns a 120 ms handshake
          into a 20 ms one, and the long haul back to the origin can run on connections that are already warm. Keep
          connections alive on every hop, including the one between your proxy and your application, where a new
          handshake per request is a common and invisible cost. Turn on HTTP/2, and HTTP/3 where the edge supports it,
          and let browsers find it through Alt-Svc. And read time to first byte as a count of round trips rather than as
          milliseconds. On a fresh connection, three of them happen before the server has done anything, so a first byte
          at 130 ms from 40 ms away is a fast server, and the same 130 ms from 5 ms away is a slow one.
        </p>
      </div>

      <SectionTitle id="costs">The costs</SectionTitle>
      <table className={shared.table}>
        <thead>
          <tr>
            <th scope="col">To the first byte</th>
            <th scope="col">Round trips</th>
            <th scope="col">At {fmtMs(DEFAULT_RTT)}</th>
          </tr>
        </thead>
        <tbody>
          {PROTOCOLS.map((p) => (
            <tr key={p.id}>
              <td>{p.label}</td>
              <td className={shared.num}>{p.rtts}</td>
              <td className={shared.num}>{fmtMs(firstByteMs(p.id, DEFAULT_RTT))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={shared.aside}>
        The lookup comes on top of every row, and so does whatever the server takes to answer. With a resumed QUIC
        connection the first byte can be back in {quic0}, {rttWord(1)}, which is the floor: no protocol can answer
        before the question has arrived and the answer has travelled back.
      </p>
      <p className={shared.source}>
        Sources: RFC 9293, section 3.5, for the TCP three-way handshake. RFC 8446, section 2, for the TLS 1.3 handshake,
        resumption and 0-RTT, and section 8 for why 0-RTT data can be replayed; RFC 5246, section 7.3, for the two
        round trip TLS 1.2 handshake; RFC 7918 for False Start. RFC 9000, section 7, and RFC 9001 for the QUIC handshake
        carrying TLS 1.3; RFC 9114 for HTTP/3, and its section 3.1.1 for discovery through Alt-Svc; RFC 7838 for
        Alt-Svc itself. RFC 9113 for HTTP/2 streams, and its section 9.1.1 for connection reuse across hostnames; RFC
        9112, section 9.3, for persistent connections in HTTP/1.1. RFC 7413 for TCP Fast Open. The HTML Standard for the
        preconnect link type. The W3C Navigation Timing Level 2 specification for what connectStart,
        secureConnectionStart, connectEnd, requestStart and responseStart mean; the measured numbers come from your own
        browser&apos;s entry for this page and never leave it. Your round trip is the smallest of three requests to each of
        three AWS regions&apos; public health endpoints after a warm-up, the nearest region shown. The drawing assumes a
        server that answers the instant the request lands, no packet loss, no TCP Fast Open, no Retry from the QUIC
        server, and a certificate small enough for the first flight.
      </p>
    </LearnPage>
  );
}
