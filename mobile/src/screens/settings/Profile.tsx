"use client";

import { LogOut, Smartphone } from "lucide-react";
import { useHub } from "@/lib/store";
import AvatarPicker from "@/components/settings/AvatarPicker";
import Screen from "@m/ui/Screen";
import { Row, Section } from "@m/ui/kit";
import { confirm } from "@m/ui/overlays";
import { isStandalone } from "@m/system/device";

/** Profilo: foto, nome, account e uscita. */
export default function Profile() {
  const { state, update, session, cloudEnabled, syncStatus, signOut } = useHub();
  const standalone = isStandalone();
  return (
    <Screen title="Profilo">
      <div className="web-page reused mx-4 mb-6 rounded-xl bg-ios-cell p-4"><AvatarPicker /></div>
      <Section header="Nome nel saluto">
        <input className="row ios-field" value={state.settings.userName} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, userName: e.target.value } }))} placeholder="Es. Papà" />
      </Section>
      <Section header="Account" footer={cloudEnabled && session ? "Gli stessi dati sono sul computer e sul telefono." : "Senza accesso i dati restano solo su questo telefono."}>
        <Row title="Accesso" value={session?.user.email ?? "Non effettuato"} />
        {cloudEnabled && session && <Row title="Salvataggio" value={syncStatus} />}
      </Section>
      {!standalone && (
        <Section header="Metti l'app nella schermata Home" footer="Così si apre a tutto schermo come le altre app, senza la barra di Safari.">
          <Row icon={Smartphone} iconBg="#007aff" multiline title="In Safari tocca Condividi, poi «Aggiungi alla schermata Home»" subtitle="Il pulsante Condividi è il quadrato con la freccia verso l'alto, in basso al centro." />
        </Section>
      )}
      {session && (
        <Section>
          <Row icon={LogOut} iconBg="#ff3b30" destructive title="Esci" onPress={async () => { if (await confirm({ title: "Uscire dall'account?", message: "I dati restano salvati: ritrovi tutto quando rientri.", ok: "Esci", destructive: true })) await signOut(); }} />
        </Section>
      )}
    </Screen>
  );
}
