import WidgetKit
import SwiftUI

struct ClusterLine: Codable {
  var verseId: String
  var citation: String
  var devanagari: String
  var takeaway: String
  var meaning: String?
}

struct TodayLine: Codable {
  var verseId: String
  var citation: String
  var devanagari: String
  var takeaway: String
  var cluster: [ClusterLine]?
}

struct KshanEntry: TimelineEntry {
  let date: Date
  let citation: String
  let takeaway: String
  let devanagari: String
}

/// One neighbour every three and a half hours, inside the 3–4 hour window.
private let rotation: TimeInterval = 3.5 * 60 * 60

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> KshanEntry {
    KshanEntry(date: Date(), citation: "Bhagavad Gita 2.47", takeaway: "Do the work that is yours.", devanagari: "")
  }

  func getSnapshot(in context: Context, completion: @escaping (KshanEntry) -> Void) {
    completion(load().first ?? placeholder(in: context))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<KshanEntry>) -> Void) {
    let lines = load()
    let start = Date()
    let entries = lines.enumerated().map { index, line in
      KshanEntry(
        date: start.addingTimeInterval(rotation * Double(index)),
        citation: line.citation,
        takeaway: line.takeaway,
        devanagari: line.devanagari
      )
    }
    let shown = entries.isEmpty ? [placeholder(in: context)] : entries
    let refresh = (shown.last?.date ?? start).addingTimeInterval(rotation)
    completion(Timeline(entries: shown, policy: .after(refresh)))
  }

  private func load() -> [KshanEntry] {
    let defaults = UserDefaults(suiteName: "group.com.kshan.journal")
    guard let raw = defaults?.string(forKey: "today"),
          let data = raw.data(using: .utf8),
          let line = try? JSONDecoder().decode(TodayLine.self, from: data) else {
      return []
    }
    let cluster = line.cluster ?? []
    if cluster.isEmpty {
      return [KshanEntry(date: Date(), citation: line.citation, takeaway: line.takeaway, devanagari: line.devanagari)]
    }
    return cluster.map { item in
      KshanEntry(date: Date(), citation: item.citation, takeaway: item.takeaway, devanagari: item.devanagari)
    }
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
    .description("A small set of relatable verses from this minute, rotating through the day.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
