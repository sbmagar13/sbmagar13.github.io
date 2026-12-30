'use client';

// The button on the home page that starts the tour (Site/Tour.tsx listens).

export default function TourButton() {
  return (
    <button
      type="button"
      className="tour-start"
      data-magnet=""
      onClick={() => window.dispatchEvent(new CustomEvent('sb:tour'))}
    >
      Show me around
    </button>
  );
}
