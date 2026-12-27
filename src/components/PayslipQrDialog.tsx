import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Copy, Download, Loader2 } from "lucide-react";

interface PayslipQrDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url?: string;
  employeeName: string;
  period: string;
}

export function PayslipQrDialog({ open, onOpenChange, url, employeeName, period }: PayslipQrDialogProps) {
  const [qr, setQr] = useState<{ url: string; image: string } | null>(null);
  const image = qr && qr.url === url ? qr.image : null;

  useEffect(() => {
    if (!open || !url) return;
    QRCode.toDataURL(url, { width: 720, margin: 4 })
      .then((generated) => setQr({ url, image: generated }))
      .catch(() => toast.error("Failed to create the QR code"));
  }, [open, url]);

  const copyImage = async () => {
    if (!image) return;
    try {
      const blob = await (await fetch(image)).blob();
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      toast.success("QR code copied. Paste it into your message.");
    } catch {
      toast.error("Could not copy the QR code. Use Download instead.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Payslip QR code</DialogTitle>
          <DialogDescription>{employeeName} · {period}</DialogDescription>
        </DialogHeader>
        <div className="flex aspect-square items-center justify-center rounded-2xl bg-white">
          {image ? (
            <img src={image} alt={`QR code for ${employeeName}'s payslip`} className="h-full w-full rounded-2xl" />
          ) : (
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Preparing QR code" />
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Scanning it opens the payslip for 7 days, with no login. Send it only to {employeeName}.
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={copyImage} disabled={!image}>
            <Copy className="h-4 w-4" />Copy QR
          </Button>
          {image ? (
            <Button asChild>
              <a href={image} download={`payslip-qr-${employeeName}-${period}.png`.replace(/[^\w.-]+/g, "-")}>
                <Download className="h-4 w-4" />Download QR
              </a>
            </Button>
          ) : (
            <Button disabled><Download className="h-4 w-4" />Download QR</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
