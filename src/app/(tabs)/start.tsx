import { View } from "react-native";
import { router } from "expo-router";
import { Contours, Icon, IconName, Page, Press, T } from "../../components/UI";
import { useTrail } from "../../state/TrailStore";

export default function Start() {
  const { palette: p } = useTrail();
  const cards: {
    title: string;
    description: string;
    icon: IconName;
    color: string;
    inverted?: boolean;
    action: () => void;
  }[] = [
    {
      title: "Just walk",
      description: "Head outside. Keep the path you take.",
      icon: "radio-button-on",
      color: p.text,
      inverted: true,
      action: () => router.push("/record"),
    },
    {
      title: "Follow a route",
      description: "Choose a GPX for your next adventure.",
      icon: "navigate",
      color: p.olive,
      inverted: true,
      action: () => router.push("/routes"),
    },
    {
      title: "Plan a route",
      description: "Mark the places you want to explore.",
      icon: "add-circle",
      color: p.raised,
      action: () => router.push("/planner"),
    },
    {
      title: "Import a hike",
      description: "Add a completed hike from a GPX file.",
      icon: "document-outline",
      color: p.raised,
      action: () => router.push("/add"),
    },
  ];
  return (
    <Page title="Start">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {cards.map((card) => (
          <Press
            key={card.title}
            accessibilityRole="button"
            accessibilityLabel={card.title}
            onPress={card.action}
            style={{
              width: "48.3%",
              minHeight: 219,
              borderRadius: 28,
              overflow: "hidden",
              backgroundColor: card.color,
            }}
          >
            <View
              style={{
                position: "absolute",
                width: "180%",
                left: -40,
                top: -30,
              }}
            >
              <Contours
                height={240}
                color={card.inverted ? p.background : p.muted}
                route
              />
            </View>
            <View
              style={{ padding: 14, flex: 1, justifyContent: "space-between" }}
            >
              <View style={{ alignSelf: "flex-end", margin: 8 }}>
                <Icon
                  name={card.icon}
                  size={33}
                  color={card.inverted ? p.background : p.text}
                />
              </View>
              <View style={{ gap: 5 }}>
                <T
                  style={{
                    color: card.inverted ? p.background : p.text,
                    fontSize: 22,
                    fontWeight: "700",
                    letterSpacing: -0.5,
                  }}
                >
                  {card.title}
                </T>
                <T
                  style={{
                    color: card.inverted ? p.background : p.muted,
                    fontSize: 15,
                    lineHeight: 21,
                  }}
                >
                  {card.description}
                </T>
              </View>
            </View>
          </Press>
        ))}
      </View>
    </Page>
  );
}
