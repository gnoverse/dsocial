import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useGnoNativeContext } from "@gnolang/gnonative";
import { User } from "@gno/types";
import { theme } from "@gno/styles/theme";
import { formatCoin } from "@gno/utils/format";

interface Props {
  activeAccount: User | undefined;
}

// The account's balance on a navy card.
export function BalanceCard({ activeAccount }: Props) {
  const [balance, setBalance] = useState<string | undefined>(undefined);

  const { gnonative } = useGnoNativeContext();

  useEffect(() => {
    if (!activeAccount) {
      return;
    }
    gnonative
      .queryAccount(activeAccount.address)
      .then((balance) => {
        setBalance((balance.accountInfo?.coins ?? []).map((coin) => formatCoin(coin.amount, coin.denom)).join(" · "));
      })
      .catch((error) => {
        console.log("Error on fetching balance", JSON.stringify(error));
        setBalance("Error on fetching balance. Please check the logs.");
      });
  }, [activeAccount]);

  if (!activeAccount) return null;

  return (
    <View style={styles.card}>
      <View style={styles.ring} />
      <Text style={styles.label}>Balance</Text>
      <Text style={styles.amount}>{balance === undefined ? "…" : balance || formatCoin(0, "ugnot")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.brand,
    borderRadius: theme.radius.card,
    padding: 16,
    gap: 4,
    overflow: "hidden",
  },
  ring: {
    position: "absolute",
    right: -30,
    top: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 1,
    borderColor: "rgba(0,110,255,0.55)",
  },
  label: {
    ...theme.type.sectionLabel,
    fontSize: 12,
    color: theme.colors.onBrandMuted,
  },
  amount: {
    fontFamily: theme.fonts.extrabold,
    fontSize: 24,
    letterSpacing: -0.5,
    color: theme.colors.white,
  },
});
