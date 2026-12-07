using System.Text.Json;
using PhoneBox.Agent;
using Xunit;

/// <summary>Ma Maison (v76) : la tablette reçoit la grille fine (grain) et « remonter » d'une page, sinon elle place
/// les widgets sur la grille normale et ceux qui dépassent disparaissent (vu sur la murale le 07.12).</summary>
public sealed class MaMaisonPublicConfigTests
{
    [Fact]
    public void PhoneConfigCarriesGrainAndReflow()
    {
        var cfg = new AgentConfig
        {
            Pages = [new PageConfig { Id = "mm-test", Title = "Test", Grain = 5, Reflow = "remonter", Widgets = [] }],
        };
        var phone = JsonSerializer.SerializeToNode(cfg.ToPublic(), ConfigStore.WriteOpts)!;
        var page = phone["pages"]!.AsArray().Single(p => (string?)p!["id"] == "mm-test")!;
        Assert.Equal(5, (int)page["grain"]!);
        Assert.Equal("remonter", (string?)page["reflow"]);
    }
}
