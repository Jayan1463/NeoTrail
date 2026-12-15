import { Tabs, TabList, TabTrigger, TabSlot } from "expo-router/ui";
import { usePathname } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, IconName, T } from "../../components/UI";
import { floatingBar } from "../../theme/design";
import { useTrail } from "../../state/TrailStore";

const tabs: {
  name: string;
  label: string;
  icon: IconName;
  selectedIcon: IconName;
  href: "/journal" | "/map" | "/start" | "/routes" | "/profile";
}[] = [
  {
    name: "journal",
    label: "Journal",
    icon: "book-outline",
    selectedIcon: "book",
    href: "/journal",
  },
  {
    name: "map",
    label: "Map",
    icon: "map-outline",
    selectedIcon: "map",
    href: "/map",
  },
  {
    name: "start",
    label: "Start",
    icon: "add-circle",
    selectedIcon: "add-circle",
    href: "/start",
  },
  {
    name: "routes",
    label: "Routes",
    icon: "folder-outline",
    selectedIcon: "folder",
    href: "/routes",
  },
  {
    name: "profile",
    label: "Profile",
    icon: "person-outline",
    selectedIcon: "person",
    href: "/profile",
  },
];
export default function TabLayout() {
  const path = usePathname(),
    insets = useSafeAreaInsets(),
    { palette: p } = useTrail();
  return (
    <Tabs style={{ flex: 1, backgroundColor: p.background }}>
      <TabSlot />
      <TabList
        style={{
          position: "absolute",
          left: floatingBar.inset,
          right: floatingBar.inset,
          bottom: floatingBar.bottom(insets.bottom),
          flexDirection: "row",
          height: floatingBar.height,
          padding: 4,
          borderRadius: floatingBar.radius,
          backgroundColor: p.glass,
          borderColor: p.border,
          borderWidth: 1,
          shadowColor: "#463815",
          shadowOpacity: 0.08,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 4 },
        }}
      >
        {tabs.map((tab) => {
          const selected = path === tab.href;
          return (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <Pressable
                testID={`tab-${tab.name}`}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected }}
                style={{
                  flex: 1,
                  flexDirection: "column",
                  borderRadius: 30,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: selected ? p.raised : "transparent",
                  gap: 2,
                }}
              >
                <View>
                  <Icon
                    name={selected ? tab.selectedIcon : tab.icon}
                    size={27}
                    color={selected ? p.text : p.muted}
                  />
                </View>
                <T
                  style={{ fontSize: 11, fontWeight: selected ? "700" : "500" }}
                >
                  {tab.label}
                </T>
              </Pressable>
            </TabTrigger>
          );
        })}
      </TabList>
    </Tabs>
  );
}
