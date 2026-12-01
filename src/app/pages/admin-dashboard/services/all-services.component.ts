import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {RouterLink} from '@angular/router';
import {FormsModule} from '@angular/forms';
import {DatePipe} from '@angular/common';
import {NgOptionComponent, NgSelectComponent} from '@ng-select/ng-select';
import {Bundle, Service} from '../../../entities/eic-model';
import {BundleStatus} from '../../../entities/bundle-status';
import {ResourceService} from '../../../services/resource.service';
import {AdminListComponent} from '../admin-list';
import {HttpErrorResponse} from '@angular/common/http';
import {apiErrorMessage} from '../../../shared/api-error-message';

/** An API a service can be listed on: its id in the bundle's channels, and its name in the menu. */
interface Channel {
  id: string;
  name: string;
}

@Component({
  selector: 'app-admin-all-services-dashboard',
  templateUrl: 'all-services.component.html',
  styleUrl: './all-services.component.less',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgSelectComponent, FormsModule, NgOptionComponent, RouterLink, DatePipe]
})
export class AllServicesDashboardComponent extends AdminListComponent<Bundle<Service>> {
  private resourceService = inject(ResourceService);

  protected readonly kind = 'resource';
  readonly list = this.load(parameters => this.resourceService.getBundleOfServices(parameters));
  readonly resourceState = this.statuses('Resource state');

  /** The providers of the current page's services, to filter by; the selected one is not read back from the URL. */
  readonly providerFacet = computed(() =>
    this.list()?.facets.find(facet => facet.field === 'resourceOrganisation')?.values ?? []);
  readonly provider = signal<string | null>(null);

  verifyService(id: string, active: boolean, status: BundleStatus) {
    this.verify(this.resourceService.verifyService(id, active, status));
  }

  toggleServiceActive(bundle: Bundle<Service>) {
    this.toggleActive(bundle, (id, active) => this.resourceService.publishService(id, active));
  }

  // Only in resource-catalogue-ui-openaire (see .sync-exceptions): the channels a service is listed on.
  readonly channels: readonly Channel[] = [{id: 'oa', name: 'OpenAIRE'}, {id: 'node', name: 'Scholarly Node'}];

  listedOn(bundle: Bundle<Service>, channel: Channel): boolean {
    return bundle.properties?.channels?.includes(channel.id) ?? false;
  }

  /** Takes the service off the channel when it is listed there, else lists it, then shows the page again. */
  toggleChannel(bundle: Bundle<Service>, channel: Channel) {
    const listed = this.listedOn(bundle, channel);
    this.errorMessage.set(null);
    this.showLoader.set(true);
    this.resourceService.setServiceChannel(bundle.id, channel.id, !listed).subscribe({
      error: (error: HttpErrorResponse) => {
        this.showLoader.set(false);
        this.errorMessage.set(apiErrorMessage(error, `${listed ? 'Removing from' : 'Adding to'} ${channel.name} failed`));
      },
      complete: () => {
        this.showLoader.set(false);
        this.reload.next();
      }
    });
  }

  deleteService(bundle: Bundle<Service>) {
    this.showLoader.set(true);
    this.resourceService.deleteService(bundle.id).subscribe({
      error: error => {
        this.showLoader.set(false);
        this.errorMessage.set('Something went bad. ' + error.error);
      },
      complete: () => window.location.reload()
    });
  }
}
