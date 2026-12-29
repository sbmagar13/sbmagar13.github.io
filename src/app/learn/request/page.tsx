import Link from '@/components/Site/Link';
import LearnPage, { learnMetadata } from '@/components/Learn/LearnPage';
import { SectionTitle } from '@/components/Site/Page';
import shared from '@/components/Learn/learn.module.css';
import styles from './explainer.module.css';
import Explainer, { Step } from './Explainer';

export const metadata = learnMetadata('request');

// The prose is server rendered here and handed to the client component as
// children; Explainer draws the waterfall above it and fills in the
// visitor's own number beside each heading.
export default function Page() {
  return (
    <LearnPage
      slug="request"
      intro={
        <>
          Everything below is read from your browser&apos;s own clock, through the Performance API, after the fact.
          The numbers never leave your browser.
        </>
      }
    >
      <Explainer>
        <Step id="dns" title="DNS: the name becomes an address">
          <p>
            Your browser cannot send anything to a name. Packets go to addresses, so before the first byte can leave,
            sagarbudhathoki.com has to become one. The browser asks a resolver: your router, your provider&apos;s, or
            a public one you chose. That is one round trip. If the resolver has the answer cached, that round trip
            is the whole cost.
          </p>
          <p>
            If it does not, it asks on your behalf, top down: a root server for who runs <code>.com</code>, a{' '}
            <code>.com</code> server for who runs this name, and that server for the address. Each hop is a round
            trip for the resolver, which is why a cold lookup can take a noticeable fraction of a second and a warm
            one a few milliseconds. Every answer carries a time to live, in seconds, and each cache on the way may
            keep it that long. Your operating system and your browser keep small caches too, so a lookup that reads
            0 ms here means the address was already known somewhere close.
          </p>
        </Step>

        <Step id="tcp" title="TCP: one round trip to say hello">
          <p>
            With an address in hand, the browser opens a connection. TCP starts with a three-way handshake: the
            browser sends SYN, the server answers SYN-ACK, the browser sends ACK. The first two legs are one full
            round trip, and the browser can put its first real bytes right behind the third, so the handshake costs
            exactly one round trip, no more and no less. Nothing clever on either end removes it. Only a shorter
            distance shrinks it.
          </p>
          <p>
            A connection that is already open costs nothing. Browsers keep connections alive after a response and
            reuse them for the next request to the same host, which is what the Measure again button above usually
            shows: a second fetch with no DNS and no handshake at all. The round trip itself is set by distance and
            by the speed of light in glass; <Link href="/learn/latency">the latency ladder</Link> puts your own round
            trips on that scale.
          </p>
        </Step>

        <Step id="tls" title="TLS: agreeing on a secret">
          <p>
            On top of the open connection, the browser and the server agree on keys, so that everything after is
            encrypted. With TLS 1.3 this takes one round trip: the browser sends a ClientHello that already includes
            its half of the key exchange, the server answers with its half, its certificate and a Finished message,
            and the browser can send the request straight away. TLS 1.2 needed two round trips, because the key
            exchange only started after the server had spoken. If you have been here before, TLS 1.3 can resume with
            a pre-shared key, and can even send the request in the very first flight, called 0-RTT. Browsers only
            do that for requests that are safe to replay, such as a plain GET.
          </p>
          <p>
            HTTP/3 folds this step in. It runs over QUIC instead of TCP, and QUIC carries the TLS 1.3 handshake
            inside its own, so transport and encryption are set up together in one round trip, or none on
            resumption. A browser usually learns that a site speaks HTTP/3 from an Alt-Svc header on an earlier
            HTTP/2 response, so the first visit tends to be h2 and later ones h3. When this was written, GitHub
            Pages did not send that header, so visits here are HTTP/2.
          </p>
        </Step>

        <Step id="ttfb" title="The request, and the first byte back">
          <p>
            Now a request leaves: <code>GET /learn/request/</code>, a handful of headers, a few hundred bytes. The
            measured time runs from the moment it is sent to the moment the first byte of the answer arrives, so it
            holds one round trip plus whatever the server did in between. On a site that builds pages on demand,
            this is where the database queries and the templates hide. Here there is nothing to build.
          </p>
          <p>
            This site is a folder of static files on GitHub Pages, served through a CDN. The cache node nearest you
            looks the file up and streams it; if that node does not have it yet, it fetches it from the origin
            first, so you may see a slow first byte once and a quick one after. The time to first byte here is
            mostly the distance to that node, which nobody can change from this side.
          </p>
          <p>
            Over HTTP/2, every file this page needs shares the one connection you just paid for, interleaved as
            streams, with compressed headers. HTTP/1.1 allowed one request in flight per connection, so browsers
            opened six and queued the rest. HTTP/2 removed the queue, and HTTP/3 went one further: a lost packet
            holds up only its own stream instead of all of them.
          </p>
          <div className={shared.aside} role="note">
            GitHub Pages sends <code>Cache-Control: max-age=600</code>, so if you come back to this page within ten
            minutes through a link or the address bar, your browser may serve it from its own cache: no lookup, no
            handshake, and the figure above will say so. The reload button asks the server whether your copy is
            still current instead, which shows up as a small first byte and almost no download.
          </div>
        </Step>

        <Step id="download" title="Download: the rest of the bytes">
          <p>
            Once the first byte is in, the rest follows, and how long it takes depends on how many bytes there are
            and on how fast the connection is allowed to send them. A new TCP connection does not trust the path yet.
            It starts by sending about ten packets, roughly 14 kB, then waits to hear they arrived, then doubles, and
            doubles again, a scheme called slow start. A file that fits in those first ten packets arrives in the
            same round trip as its first byte. A larger one pays another round trip for each doubling until it is
            done, which is why the first 14 kB are the cheapest bytes a page will ever send.
          </p>
          <p>
            Compression happens before any of this. The server sends the HTML gzipped or with Brotli, and the browser
            unpacks it as it arrives; the two byte counts in the figure show how much that saved today.
          </p>
        </Step>

        <Step id="parse" title="Parse, paint, and wake up">
          <p>
            The browser does not wait for the last byte to start. It parses HTML as it streams in, builds the
            document tree, and holds off painting until the stylesheet has arrived, because painting unstyled text
            and then restyling it would look worse than a short wait. The fonts come next. Archivo and IBM Plex
            Mono are served from this origin by next/font, so no new host has to be looked up or shaken hands with,
            and they load with <code>font-display: swap</code>: text paints at once in a fallback sized to match, and
            swaps when the real face lands.
          </p>
          <p>
            Then the scripts. This page is static HTML, but the live numbers need code: React boots, reads the markup
            it was given and attaches to it, which is called hydration. DOMContentLoaded fires once the HTML is
            parsed and the deferred scripts have run; load fires when everything, fonts and images included, has
            arrived. The row marked &quot;script awake&quot; on the figure is the moment this component first ran in
            your browser, and &quot;first paint&quot; is when your browser first put pixels on the screen, where it
            reports that.
          </p>
        </Step>
      </Explainer>

      <SectionTitle id="needle">What would move the needle</SectionTitle>
      <ul className={`${shared.prose} ${styles.needle}`}>
        <li>
          <strong>A nearer CDN node.</strong> The distance to it sets the round trip, and the handshakes and the first
          byte are each a multiple of that round trip. Nothing on this page can shorten a cable.
        </li>
        <li>
          <strong>A warm connection.</strong> The second request on an open connection skips DNS, TCP and TLS
          entirely; Measure again shows that. It is also why one host for everything beats many.
        </li>
        <li>
          <strong>Fewer bytes.</strong> Under the first congestion window, about 14 kB, a file lands with its first
          byte; past it, each doubling costs another round trip. The compressed size of this page&apos;s HTML is in
          the figure.
        </li>
        <li>
          <strong>No third parties.</strong> Each new host costs its own lookup and handshakes before it can send a
          byte. This site loads one, the GoatCounter page counter, after the page is interactive, so it sits off the
          path to the first paint.
        </li>
      </ul>

      <p className={shared.source}>
        Sources: MDN, Navigation Timing API and Resource Timing API, for what each timestamp means and when
        transferSize reads zero. RFC 9293 (TCP) for the three-way handshake. RFC 8446 (TLS 1.3), section 2, for the
        one round trip handshake and 0-RTT; RFC 5246 for TLS 1.2. RFC 9000 (QUIC) and RFC 9114 (HTTP/3); RFC 9113
        (HTTP/2) for streams and header compression; RFC 7838 for Alt-Svc. RFC 6928 for the initial congestion
        window of ten segments. Hosting details from this site&apos;s own response headers in December 2026 (server:
        GitHub.com, a Fastly cache node in via and x-served-by, cache-control: max-age=600, no Alt-Svc) and from
        the colophon.
      </p>
    </LearnPage>
  );
}
