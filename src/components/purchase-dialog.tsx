import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { savePurchase, type BoardItem } from "@/lib/boards.functions";
import { purchaseSchema } from "@/lib/purchases";

export function PurchaseDialog({
  item,
  userId,
  boardId,
  onClose,
}: {
  item: BoardItem;
  userId: string;
  boardId: string;
  onClose: () => void;
}) {
  const [price, setPrice] = useState(
    item.priceCents === null ? "" : (item.priceCents / 100).toFixed(2),
  );
  const [shop, setShop] = useState(item.shop ?? "");
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const runSave = useServerFn(savePurchase);
  const save = useMutation({
    mutationFn: () => runSave({ data: { itemId: item.id, price, shop } }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["board", userId, boardId] }),
        queryClient.invalidateQueries({ queryKey: ["boards", userId] }),
      ]);
      onClose();
    },
    onError: () => setError("Purchase details weren't saved. Please try again."),
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    const parsed = purchaseSchema.safeParse({ itemId: item.id, price, shop });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details.");
      return;
    }
    setError(null);
    save.mutate();
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>Purchase details</DialogTitle>
          <DialogDescription>
            {item.title}. Both fields are optional. Only acquired, non-hidden items count toward
            your spending total.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-5" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="purchase-price">Price paid (USD)</Label>
            <Input
              id="purchase-price"
              inputMode="decimal"
              placeholder="0.00"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              disabled={save.isPending}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="purchase-shop">Shop</Label>
            <Input
              id="purchase-shop"
              placeholder="Where did you get it?"
              maxLength={200}
              value={shop}
              onChange={(event) => setShop(event.target.value)}
              disabled={save.isPending}
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving" : "Save details"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
