using System.Text.Json;

namespace PhoneBox.Agent;

internal static class StackWidgets
{
    internal sealed record Child(string Id, string Type, bool Enabled, Dictionary<string, JsonElement>? Options);
    // Ma Maison mm83 : la « zone remplie par priorité » (mmremplir) range ses widgets comme une Smart Stack
    static bool IsContainer(string? type) => type is "stack" or "mmremplir";
    public static IReadOnlyList<Child> Children(WidgetConfig parent)
    {
        if (!IsContainer(parent.Type) || parent.Options is null || !parent.Options.TryGetValue("widgets", out var raw)) return [];
        try
        {
            if (raw.ValueKind == JsonValueKind.String) raw = JsonSerializer.Deserialize<JsonElement>(raw.GetString() ?? "[]");
            if (raw.ValueKind != JsonValueKind.Array) return [];
            return raw.EnumerateArray().Take(parent.Type == "stack" ? 12 : 20).Where(x => x.ValueKind == JsonValueKind.Object
                && x.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.String
                && type.GetString() is not ("stack" or "command" or "mmremplir") && Catalog.IsWidget(type.GetString()!))
                .Select((x, index) => new Child(x.TryGetProperty("id", out var id) && id.ValueKind == JsonValueKind.String
                    ? id.GetString()! : "card-" + index, x.GetProperty("type").GetString()!,
                    (!x.TryGetProperty("enabled", out var on) || on.ValueKind != JsonValueKind.False)
                        && (!x.TryGetProperty("active", out var active) || active.ValueKind != JsonValueKind.False),
                    x.TryGetProperty("options", out var options) && options.ValueKind == JsonValueKind.Object
                        ? JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(options) : null
                )).ToList();
        }
        catch (JsonException) { return []; }
    }

    public static Dictionary<string, JsonElement>? PublicOptions(WidgetConfig w)
    {
        if (w.Type == "command") return w.Options?.Where(o => o.Key is "title" or "interval").ToDictionary();
        if (!IsContainer(w.Type) || w.Options is null) return w.Options;
        var options = w.Options.ToDictionary();
        if (options.ContainsKey("widgets")) options["widgets"] = JsonSerializer.SerializeToElement(Children(w)
            .Select(child => new { id = child.Id, type = child.Type, enabled = child.Enabled, options = child.Options }));
        return options;
    }
}
