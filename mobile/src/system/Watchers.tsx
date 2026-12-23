"use client";

import { useHub } from "@/lib/store";
import DeadlineWatcher from "@/components/notifications/DeadlineWatcher";
import PaymentsWatcher from "@/components/budget/PaymentsWatcher";
import ChatWatcher from "@/components/chat/ChatWatcher";
import CallHost from "@/components/calls/CallOverlay";
import SportWatcher from "@/components/sport/SportWatcher";
import ParcelWatcher from "@/components/parcels/ParcelWatcher";
import SharedWatcher from "@/components/people/SharedWatcher";
import ChessWatcher from "@/components/chess/ChessWatcher";
import ShoppingWatcher from "@/components/shopping/ShoppingWatcher";
import SharedNotesSync from "@/components/notes/SharedNotesSync";
import GoogleCalendarSync from "@/components/calendar/GoogleCalendarSync";
import GoogleTasksSync from "@/components/calendar/GoogleTasksSync";
import ICloudCalendarSync from "@/components/calendar/ICloudCalendarSync";
import UpcomingMoments from "@/components/moments/UpcomingMoments";
import { DriveWatcher } from "@/components/settings/DriveSync";
import { TimerEngine } from "@/components/timer/TimerOverlay";
import StaleNotifications from "@m/system/StaleNotifications";

/**
 * Lavori in sottofondo: sono gli stessi dell'app web (nessuna interfaccia), così avvisi,
 * sincronizzazioni con Google e iCloud, partite, pacchi e chat funzionano uguali anche sul telefono.
 * I nuovi video e podcast invece li controlla il server delle notifiche push (rispetta le spunte).
 */
export default function Watchers() {
  const { state, authStatus } = useHub();
  const on = authStatus === "connesso";
  return (
    <>
      <DeadlineWatcher />
      <PaymentsWatcher />
      <ChatWatcher />
      <CallHost />
      <SportWatcher />
      {on && <ParcelWatcher />}
      <SharedWatcher />
      <ChessWatcher />
      {on && <ShoppingWatcher />}
      {on && <SharedNotesSync />}
      {on && <GoogleCalendarSync />}
      {on && <GoogleTasksSync />}
      {on && <ICloudCalendarSync />}
      {on && state.settings.driveSync && <DriveWatcher />}
      <UpcomingMoments />
      <TimerEngine />
      {on && <StaleNotifications />}
    </>
  );
}
