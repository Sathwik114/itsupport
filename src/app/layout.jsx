import "./globals.css";
import NativeTitleBar from "./NativeTitleBar";

export const metadata = {
  title: "IT Support",
  description: "Devleoped by IT Team",
  icons: {
    icon: "/images/app-logo.png",
    shortcut: "/images/app-logo.png",
    apple: "/images/app-logo.png",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <NativeTitleBar />
        {children}
      </body>
    </html>
  );
}
