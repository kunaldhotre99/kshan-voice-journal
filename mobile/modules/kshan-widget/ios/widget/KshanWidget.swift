import WidgetKit
import SwiftUI

struct TodayLine: Codable {
  var verseId: String
  var citation: String
  var devanagari: String
  var takeaway: String
}

struct KshanEntry: TimelineEntry {
  let date: Date
  let citation: String
  let takeaway: String
  let devanagari: String
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> KshanEntry {
    KshanEntry(date: Date(), citation: "Bhagavad Gita 2.47", takeaway: "Do the work that is yours.", devanagari: "")
  }

  func getSnapshot(in context: Context, completion: @escaping (KshanEntry) -> Void) {
    completion(load())
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<KshanEntry>) -> Void) {
    completion(Timeline(entries: [load()], policy: .after(Date().addingTimeInterval(60 * 30))))
  }

  private func load() -> KshanEntry {
    let defaults = UserDefaults(suiteName: "group.com.kshan.journal")
    if let raw = defaults?.string(forKey: "today"),
       let data = raw.data(using: .utf8),
       let line = try? JSONDecoder().decode(TodayLine.self, from: data) {
      return KshanEntry(date: Date(), citation: line.citation, takeaway: line.takeaway, devanagari: line.devanagari)
    }
    return placeholder(in: .init())
  }
}

struct KshanWidgetEntryView: View {
  var entry: Provider.Entry

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text("KSHAN")
        .font(.caption2)
        .foregroundStyle(Color(red: 0.72, green: 0.29, blue: 0.13))
      Text(entry.takeaway)
        .font(.headline)
        .foregroundStyle(Color(red: 0.16, green: 0.13, blue: 0.09))
      Text(entry.citation)
        .font(.caption)
        .foregroundStyle(Color(red: 0.45, green: 0.41, blue: 0.36))
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .padding(12)
    .containerBackground(Color(red: 0.96, green: 0.94, blue: 0.90), for: .widget)
  }
}

struct KshanWidget: Widget {
  let kind = "KshanWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: Provider()) { entry in
      KshanWidgetEntryView(entry: entry)
    }
    .configurationDisplayName("Today’s line")
    .description("The verse and the one line to carry from this minute.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
