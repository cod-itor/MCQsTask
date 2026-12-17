"use client";

import { useState } from "react";
import PracticeTest from "@/components/pages/practice-test";
import SubjectSidebar from "@/components/subject-sidebar";
import { useRouter } from "next/navigation";
import { useDarkMode } from "@/lib/dark-mode-context";
import { useRememberOfflineSet } from "@/lib/offline/use-remember-set";

export default function PracticePage() {
  // Keep a copy of the open set for offline practice.
  useRememberOfflineSet("mcq");
  const router = useRouter();
  const { darkMode } = useDarkMode();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const handleBack = () => {
    router.back();
  };

  const handleOpenMobileSidebar = () => {
    setIsSidebarOpen(true);
  };

  const handleCloseSidebar = () => {
    setIsSidebarOpen(false);
  };

  return (
    <>
      {/* Backdrop */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 md:hidden"
          onClick={handleCloseSidebar}
        />
      )}

      {/* Sidebar - only show on mobile when open */}
      <div
        className={`fixed inset-y-0 left-0 w-64 transform transition-transform duration-300 z-50 md:hidden ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <SubjectSidebar
          isOpen={isSidebarOpen}
          onClose={handleCloseSidebar}
          darkMode={darkMode}
        />
      </div>

      {/* Main Content */}
      <PracticeTest
        onBack={handleBack}
        darkMode={darkMode}
        onOpenMobileSidebar={handleOpenMobileSidebar}
      />
    </>
  );
}
