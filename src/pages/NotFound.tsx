import { Link } from "react-router";
import { preloadFonts } from "@/lib/fonts.ts";
import { PageHead, usePage } from "@/lib/page.tsx";
import { prefetch } from "@/lib/prefetch.ts";
import { useSky } from "@/lib/sky.ts";
import { MessagePage } from "@/ui/MessagePage.tsx";

export function NotFound() {
  preloadFonts("light", "regular");
  const h1 = usePage();

  useSky({ dim: 0.4, night: 1 });

  return (
    <MessagePage
      h1={h1}
      title="Nothing stands here."
      message="Whatever stood here has set below the horizon."
    >
      <PageHead name="Not found" canonical={false} />
      <Link
        prefetch={prefetch}
        to="/"
        className="pill mt-10 text-body hover:text-accent"
      >
        Return to the collection
      </Link>
    </MessagePage>
  );
}

export default NotFound;
