"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { ToastViewport, type ToastItem } from "@commerceops/ui";

/**
 * 購物車 mock 狀態（client state）：只計數 + toast，不做真結帳。
 * 商品資料本身是 server 來的 props，不複製進 client store。
 */
interface CartContextValue {
  count: number;
  addToCart: (productName: string, qty: number) => void;
}

const CartContext = createContext<CartContextValue>({ count: 0, addToCart: () => {} });

export function useCart(): CartContextValue {
  return useContext(CartContext);
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const addToCart = useCallback((productName: string, qty: number) => {
    setCount((c) => c + qty);
    const id = nextId.current++;
    setToasts((prev) => [
      ...prev,
      {
        id,
        tone: "success" as const,
        title: "已加入購物車（mock）",
        description: `${productName} × ${qty}，展示專案不做真結帳`,
      },
    ]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3600);
  }, []);

  return (
    <CartContext.Provider value={{ count, addToCart }}>
      {children}
      <ToastViewport
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </CartContext.Provider>
  );
}
