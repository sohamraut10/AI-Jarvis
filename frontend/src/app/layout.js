import "./globals.css";

export const metadata = {
  title: "JARVIS",
  description: "Local AI Coding Assistant",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="bg-gray-950 text-gray-100 font-mono antialiased">
        {children}
      </body>
    </html>
  );
}
