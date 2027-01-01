import { toast } from "sonner";

export function studyNotice(response: Response) {
  if (Number(response.headers.get("X-Study-Missed")) > 0)
    toast.warning("Some automatic study sessions no longer fit. Review your study week.", {
      action: { label: "Review", onClick: () => window.location.assign("/year?section=Study") },
    });
}
