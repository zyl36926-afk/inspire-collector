import type { Metadata } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { cn } from "@/lib/utils"

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" })

export const metadata: Metadata = {
  title: "不凡灵感收集器",
  description: "Inspire Collector - 多智能体灵感收集系统",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="zh-CN" className={cn("dark font-sans", inter.variable)}>
      <body className="antialiased">{children}</body>
    </html>
  )
}
