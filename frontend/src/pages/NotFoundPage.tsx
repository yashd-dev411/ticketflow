import { Link } from "react-router-dom";
import { Button } from "../components/ui";
import { ArrowRightIcon } from "../components/icons";

export function NotFoundPage() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <p className="font-display text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
        Error 404
      </p>
      <h1 className="mt-4 text-[clamp(2rem,5vw,3.2rem)]">This door leads nowhere</h1>
      <p className="mt-4 max-w-md text-[15px] text-muted">
        The page you asked for is not part of TicketFlow. Head back to the listings — there is
        probably something better on.
      </p>
      <Link to="/" className="mt-8">
        <Button>
          Back to events
          <ArrowRightIcon width={16} height={16} />
        </Button>
      </Link>
    </div>
  );
}
